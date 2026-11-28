// Publishes business events (RequestCreated, ReportCreated, ...) to an Amazon SQS queue.
//
// Why a queue? The API answers the user straight away. Slower follow-up work
// (notifications, statistics) can be done later by a separate consumer. If that
// consumer is down, the messages wait safely in the queue, and messages that keep
// failing are moved to the dead-letter queue (campus-marketplace-events-dlq).
//
// "Best effort": the database write has already happened when we publish, so a
// failed publish is only LOGGED and never breaks the user's request.
//
// Settings (environment variables):
//   EVENTS_QUEUE_NAME  queue name, e.g. campus-marketplace-events. Empty = only log (laptop default).
//   AWS_ENDPOINT_URL   Floci address: http://localhost:4566 on the laptop,
//                      http://floci:4566 inside Floci's Lambda containers. Empty = real AWS.
//   AWS_REGION         defaults to us-east-1.
const { SQSClient, GetQueueUrlCommand, SendMessageCommand } = require('@aws-sdk/client-sqs');

let client = null;
let queueUrlPromise = null;

function log(level, type, details) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, type, ...details });
  if (level === 'warn') console.warn(line);
  else console.log(line);
}

function getClient() {
  if (!client) {
    const endpoint = (process.env.AWS_ENDPOINT_URL || '').trim();
    client = new SQSClient({
      region: process.env.AWS_REGION || 'us-east-1',
      ...(endpoint && { endpoint }),
      maxAttempts: 2,
      // Short timeouts: a slow or missing queue must not make the user wait.
      requestHandler: { connectionTimeout: 2000, requestTimeout: 3000 },
    });
  }
  return client;
}

// Look the queue URL up once and remember it (retry next time if it failed).
function getQueueUrl(queueName) {
  if (!queueUrlPromise) {
    queueUrlPromise = getClient()
      .send(new GetQueueUrlCommand({ QueueName: queueName }))
      .then((out) => out.QueueUrl)
      .catch((error) => { queueUrlPromise = null; throw error; });
  }
  return queueUrlPromise;
}

async function publishEvent(type, payload) {
  const event = { type, payload, occurredAt: new Date().toISOString() };
  const queueName = (process.env.EVENTS_QUEUE_NAME || '').trim();

  if (!queueName) {
    log('info', 'EVENT', { event, published: false }); // no queue configured: log only
    return;
  }

  try {
    const QueueUrl = await getQueueUrl(queueName);
    const out = await getClient().send(new SendMessageCommand({
      QueueUrl,
      MessageBody: JSON.stringify(event),
      MessageAttributes: { eventType: { DataType: 'String', StringValue: type } },
    }));
    log('info', 'EVENT', { event, published: true, messageId: out.MessageId });
  } catch (error) {
    // Never throw: the request already succeeded in the database.
    log('warn', 'EVENT_PUBLISH_FAILED', { eventType: type, error: error.name, message: error.message });
  }
}

module.exports = { publishEvent };
