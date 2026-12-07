import {
  handleSocialWebhookPost,
  handleSocialWebhookVerify,
} from '@/lib/channels/handle-social-webhook';

export async function GET(request: Request) {
  return handleSocialWebhookVerify(request);
}

export async function POST(request: Request) {
  return handleSocialWebhookPost(request);
}
