import { NextResponse } from 'next/server';
import { BackendError, updateAiUpstreamSettings, type AiUpstreamPreference } from '@/lib/backend';

function normalizeProvider(value: FormDataEntryValue | null): AiUpstreamPreference['provider'] {
  return value === 'openai' || value === 'anthropic' ? value : 'default';
}

function normalizeText(value: FormDataEntryValue | null) {
  return String(value || '').trim();
}

function redirectTo(pathname: string, request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
  const protocol = request.headers.get('x-forwarded-proto') || url.protocol.replace(/:$/, '') || 'http';
  return NextResponse.redirect(new URL(pathname, `${protocol}://${host}`), 303);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const provider = normalizeProvider(formData.get('provider'));
  const aiUpstream: AiUpstreamPreference = { provider };
  const baseUrl = normalizeText(formData.get('baseUrl'));
  const apiKey = normalizeText(formData.get('apiKey'));
  const model = normalizeText(formData.get('model'));

  if (baseUrl) aiUpstream.baseUrl = baseUrl;
  if (apiKey) aiUpstream.apiKey = apiKey;
  if (model) aiUpstream.model = model;

  if (provider === 'default' && (baseUrl || apiKey || model)) {
    aiUpstream.provider = 'openai';
  }

  try {
    await updateAiUpstreamSettings(aiUpstream);
    return redirectTo('/settings/ai-upstream?saved=1', request);
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      return redirectTo('/login', request);
    }
    return redirectTo('/settings/ai-upstream?error=save_failed', request);
  }
}

