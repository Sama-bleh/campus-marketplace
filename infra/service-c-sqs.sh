#!/usr/bin/env bash
# Service C - SQS event queue + dead-letter queue on Floci.
#
#   campus-marketplace-events      receives RequestCreated, RequestStatusChanged, MessageSent,
#                                  ReportCreated and ListingAutoHidden events from the API
#   campus-marketplace-events-dlq  a message that fails to be processed 3 times is moved here
#
# Safe to run twice: create-queue returns the existing queue, and the attributes are
# (re)applied with set-queue-attributes.
#
# Usage (Git Bash, Floci running):   bash infra/service-c-sqs.sh
set -eo pipefail

export AWS_PROFILE="${AWS_PROFILE:-floci}"   # profile pointing the AWS CLI at http://localhost:4566
export AWS_PAGER=""                           # never open "less"
export MSYS_NO_PATHCONV=1                     # stop Git Bash rewriting arguments that look like paths

QUEUE_NAME="campus-marketplace-events"
DLQ_NAME="campus-marketplace-events-dlq"
MAX_RECEIVE_COUNT=3
RETENTION_SECONDS=345600       # main queue keeps messages 4 days
DLQ_RETENTION_SECONDS=1209600  # DLQ keeps messages 14 days (the maximum) so failures can be inspected

info() { printf '\033[36m==> %s\033[0m\n' "$*"; }
ok()   { printf '\033[32m  OK  %s\033[0m\n' "$*"; }

# The AWS CLI is a Windows program: give it a Windows path for file:// arguments.
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
win_path() { cygpath -w "$1" 2>/dev/null || echo "$1"; }

info "Dead-letter queue $DLQ_NAME"
DLQ_URL=$(aws sqs create-queue --queue-name "$DLQ_NAME" --query QueueUrl --output text)
aws sqs set-queue-attributes --queue-url "$DLQ_URL" \
  --attributes "MessageRetentionPeriod=$DLQ_RETENTION_SECONDS"
DLQ_ARN=$(aws sqs get-queue-attributes --queue-url "$DLQ_URL" \
  --attribute-names QueueArn --query Attributes.QueueArn --output text)
ok "$DLQ_ARN"

info "Main queue $QUEUE_NAME (after $MAX_RECEIVE_COUNT failed receives -> $DLQ_NAME)"
QUEUE_URL=$(aws sqs create-queue --queue-name "$QUEUE_NAME" --query QueueUrl --output text)
cat > "$TMP_DIR/attributes.json" <<EOF
{
  "MessageRetentionPeriod": "$RETENTION_SECONDS",
  "RedrivePolicy": "{\"deadLetterTargetArn\":\"$DLQ_ARN\",\"maxReceiveCount\":\"$MAX_RECEIVE_COUNT\"}"
}
EOF
aws sqs set-queue-attributes --queue-url "$QUEUE_URL" \
  --attributes "file://$(win_path "$TMP_DIR/attributes.json")"
ok "redrive policy set"

echo
echo "Queue URL: $QUEUE_URL"
echo "DLQ URL:   $DLQ_URL"
