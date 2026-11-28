#!/usr/bin/env bash
# Service C (Requests, Messaging, Reports) -> Lambda campus-requests-api behind the shared
# HTTP API campus-marketplace-http-api, on Floci.
#
#   a. IAM role campus-requests-lambda-role (least privilege: SQS send + own CloudWatch logs)
#   b. npm run zip  ->  create or update Lambda campus-requests-api
#   c. HTTP API (reused if it exists) + AWS_PROXY integration (payload 2.0) + Service C routes
#   d. $default stage with auto-deploy + permission for API Gateway to invoke the Lambda
#   e. prints the API URL
#
# Safe to run again: every step checks what already exists and creates or updates it.
# NO SECRETS IN THIS FILE: they come from infra/service-c-env.json (git-ignored), and every
# Lambda command uses --query so the environment variables are never printed.
#
# Needs: Floci running, the SQS queue from infra/service-c-sqs.sh, infra/service-c-env.json.
# Usage (Git Bash, from anywhere):   bash infra/service-c-lambda.sh
set -eo pipefail

export AWS_PROFILE="${AWS_PROFILE:-floci}"
export MSYS_NO_PATHCONV=1   # stop Git Bash turning "/api/..." into "C:/Program Files/Git/api/..."
export AWS_PAGER=""

REGION="us-east-1"
ACCOUNT_ID="000000000000"
FUNCTION_NAME="campus-requests-api"
ROLE_NAME="campus-requests-lambda-role"
POLICY_NAME="campus-requests-lambda-policy"
API_NAME="campus-marketplace-http-api"
QUEUE_NAME="campus-marketplace-events"
RUNTIME="nodejs22.x"
HANDLER="src/lambda.handler"
TIMEOUT=15
MEMORY=512

QUEUE_ARN="arn:aws:sqs:$REGION:$ACCOUNT_ID:$QUEUE_NAME"
LOG_GROUP_ARN="arn:aws:logs:$REGION:$ACCOUNT_ID:log-group:/aws/lambda/$FUNCTION_NAME"
FUNCTION_ARN="arn:aws:lambda:$REGION:$ACCOUNT_ID:function:$FUNCTION_NAME"

# Service C paths. Each one gets its METHOD route plus an OPTIONS route (CORS preflight,
# answered by the Express cors() middleware inside the Lambda).
ROUTES=(
  "GET /api/health"
  "GET /api/health/db"
  "POST /api/requests"
  "GET /api/requests"
  "GET /api/requests/{id}"
  "PATCH /api/requests/{id}/status"
  "GET /api/requests/{id}/messages"
  "POST /api/requests/{id}/messages"
  "POST /api/reports"
)

info() { printf '\033[36m==> %s\033[0m\n' "$*"; }
ok()   { printf '\033[32m  OK  %s\033[0m\n' "$*"; }
fail() { printf '\033[31m  FAIL %s\033[0m\n' "$*"; exit 1; }

# Run from the repo root so the relative file:// paths work for the (Windows) AWS CLI.
cd "$(dirname "$0")/.."
[ -f infra/service-c-env.json ] || fail "infra/service-c-env.json is missing (it holds the Lambda secrets, git-ignored)"
[ -f infra/trust-policy.json ]  || fail "infra/trust-policy.json is missing"

# Generated files (role policy, API id/url) go in infra/.build/ (git-ignored)
BUILD_DIR="infra/.build"
mkdir -p "$BUILD_DIR"

# ---------------------------------------------------------------------------------------
info "a. IAM role $ROLE_NAME"
if aws iam get-role --role-name "$ROLE_NAME" --query Role.Arn --output text >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "$ROLE_NAME" --policy-document file://infra/trust-policy.json
  ok "role exists (trust policy refreshed)"
else
  aws iam create-role --role-name "$ROLE_NAME" \
    --assume-role-policy-document file://infra/trust-policy.json --query Role.Arn --output text
  ok "role created"
fi
ROLE_ARN=$(aws iam get-role --role-name "$ROLE_NAME" --query Role.Arn --output text)

cat > "$BUILD_DIR/service-c-role-policy.json" <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublishServiceCEvents",
      "Effect": "Allow",
      "Action": ["sqs:GetQueueUrl", "sqs:SendMessage"],
      "Resource": "$QUEUE_ARN"
    },
    {
      "Sid": "WriteOwnLogs",
      "Effect": "Allow",
      "Action": ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
      "Resource": ["$LOG_GROUP_ARN", "$LOG_GROUP_ARN:*"]
    }
  ]
}
EOF
aws iam put-role-policy --role-name "$ROLE_NAME" --policy-name "$POLICY_NAME" \
  --policy-document "file://$BUILD_DIR/service-c-role-policy.json"
ok "inline policy $POLICY_NAME (sqs:GetQueueUrl, sqs:SendMessage on $QUEUE_NAME + own logs)"

# ---------------------------------------------------------------------------------------
info "b. Package backend -> backend/lambda.zip"
rm -f backend/lambda.zip
(cd backend && npm run zip --silent)
[ -f backend/lambda.zip ] || fail "npm run zip did not create backend/lambda.zip"
ok "lambda.zip $(du -h backend/lambda.zip | cut -f1)"

wait_for_lambda() {
  for _ in $(seq 1 60); do
    read -r STATE UPDATE <<<"$(aws lambda get-function-configuration --function-name "$FUNCTION_NAME" \
      --query '[State, LastUpdateStatus]' --output text)"
    if [ "$STATE" = "Failed" ] || [ "$UPDATE" = "Failed" ]; then fail "Lambda state $STATE / $UPDATE"; fi
    if [ "$STATE" = "Active" ] && { [ "$UPDATE" = "Successful" ] || [ "$UPDATE" = "None" ]; }; then return 0; fi
    sleep 2
  done
  fail "Lambda did not become Active (state $STATE / $UPDATE)"
}

info "b. Lambda $FUNCTION_NAME ($RUNTIME, $HANDLER, ${TIMEOUT}s, ${MEMORY} MB)"
if aws lambda get-function --function-name "$FUNCTION_NAME" --query Configuration.FunctionName --output text >/dev/null 2>&1; then
  aws lambda update-function-code --function-name "$FUNCTION_NAME" \
    --zip-file fileb://backend/lambda.zip --query '[FunctionName, LastUpdateStatus]' --output text
  wait_for_lambda
  aws lambda update-function-configuration --function-name "$FUNCTION_NAME" \
    --runtime "$RUNTIME" --handler "$HANDLER" --role "$ROLE_ARN" \
    --timeout "$TIMEOUT" --memory-size "$MEMORY" \
    --environment file://infra/service-c-env.json \
    --query '[FunctionName, Runtime, LastUpdateStatus]' --output text
  ok "code and configuration updated"
else
  aws lambda create-function --function-name "$FUNCTION_NAME" \
    --runtime "$RUNTIME" --handler "$HANDLER" --role "$ROLE_ARN" \
    --timeout "$TIMEOUT" --memory-size "$MEMORY" \
    --zip-file fileb://backend/lambda.zip \
    --environment file://infra/service-c-env.json \
    --query '[FunctionName, Runtime, State]' --output text
  ok "function created"
fi
wait_for_lambda
ok "Active"

# ---------------------------------------------------------------------------------------
info "c. HTTP API $API_NAME"
API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='$API_NAME'].ApiId | [0]" --output text)
if [ -z "$API_ID" ] || [ "$API_ID" = "None" ]; then
  API_ID=$(aws apigatewayv2 create-api --name "$API_NAME" --protocol-type HTTP --query ApiId --output text)
  ok "created $API_ID"
else
  ok "reusing $API_ID"
fi

info "c. AWS_PROXY integration (payload 2.0) -> $FUNCTION_NAME"
INTEGRATION_ID=$(aws apigatewayv2 get-integrations --api-id "$API_ID" \
  --query "Items[?IntegrationUri=='$FUNCTION_ARN'].IntegrationId | [0]" --output text)
if [ -z "$INTEGRATION_ID" ] || [ "$INTEGRATION_ID" = "None" ]; then
  INTEGRATION_ID=$(aws apigatewayv2 create-integration --api-id "$API_ID" \
    --integration-type AWS_PROXY --integration-uri "$FUNCTION_ARN" \
    --payload-format-version 2.0 --query IntegrationId --output text)
  ok "created $INTEGRATION_ID"
else
  ok "reusing $INTEGRATION_ID"
fi
TARGET="integrations/$INTEGRATION_ID"

info "c. Routes"
# All route keys once, as "RouteKey<TAB>RouteId" lines
EXISTING_ROUTES=$(aws apigatewayv2 get-routes --api-id "$API_ID" --query "Items[].[RouteKey, RouteId]" --output text)
ensure_route() {
  local key="$1" id
  id=$(printf '%s\n' "$EXISTING_ROUTES" | awk -F'\t' -v k="$key" '$1 == k { print $2; exit }')
  if [ -n "$id" ]; then
    aws apigatewayv2 update-route --api-id "$API_ID" --route-id "$id" --target "$TARGET" --query RouteKey --output text >/dev/null
    ok "$key (updated)"
  else
    aws apigatewayv2 create-route --api-id "$API_ID" --route-key "$key" --target "$TARGET" --query RouteKey --output text >/dev/null
    EXISTING_ROUTES+=$'\n'"$key"$'\t'"created"
    ok "$key (created)"
  fi
}
declare -A SEEN_PATHS=()
for ROUTE in "${ROUTES[@]}"; do
  ensure_route "$ROUTE"
  ROUTE_PATH="${ROUTE#* }"
  if [ -z "${SEEN_PATHS[$ROUTE_PATH]}" ]; then
    SEEN_PATHS[$ROUTE_PATH]=1
    ensure_route "OPTIONS $ROUTE_PATH"
  fi
done

# ---------------------------------------------------------------------------------------
info "d. Stage \$default (auto-deploy)"
if aws apigatewayv2 get-stage --api-id "$API_ID" --stage-name '$default' --query StageName --output text >/dev/null 2>&1; then
  aws apigatewayv2 update-stage --api-id "$API_ID" --stage-name '$default' --auto-deploy --query StageName --output text >/dev/null
  ok "stage exists (auto-deploy on)"
else
  aws apigatewayv2 create-stage --api-id "$API_ID" --stage-name '$default' --auto-deploy --query StageName --output text >/dev/null
  ok "stage created"
fi

info "d. Permission: API Gateway may invoke $FUNCTION_NAME"
STATEMENT_ID="apigateway-invoke-$API_ID"
aws lambda remove-permission --function-name "$FUNCTION_NAME" --statement-id "$STATEMENT_ID" >/dev/null 2>&1 || true
aws lambda add-permission --function-name "$FUNCTION_NAME" --statement-id "$STATEMENT_ID" \
  --action lambda:InvokeFunction --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:$REGION:$ACCOUNT_ID:$API_ID/*" --query Statement --output text >/dev/null
ok "source-arn arn:aws:execute-api:$REGION:$ACCOUNT_ID:$API_ID/*"

# ---------------------------------------------------------------------------------------
API_URL="http://$API_ID.execute-api.localhost.floci.io:4566"
echo "API_ID=\"$API_ID\""   > "$BUILD_DIR/service-c-vars.sh"
echo "API_URL=\"$API_URL\"" >> "$BUILD_DIR/service-c-vars.sh"
echo
info "e. Service C API URL"
echo "  $API_URL"
echo "  try: $API_URL/api/health/db"
