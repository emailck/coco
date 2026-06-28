import { NextResponse } from 'next/server';
import { BackendError, updateStoryPreferenceSettings, type StoryPreference } from '@/lib/backend';

function text(value: FormDataEntryValue | null) {
  return String(value || '').trim();
}

function lengthValue(value: FormDataEntryValue | null): StoryPreference['length'] | undefined {
  return value === 'short' || value === 'medium' || value === 'long' ? value : undefined;
}

function redirectTo(pathname: string, request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
  const protocol = request.headers.get('x-forwarded-proto') || url.protocol.replace(/:$/, '') || 'http';
  return NextResponse.redirect(new URL(pathname, `${protocol}://${host}`), 303);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const styleChoice = text(formData.get('style'));
  const customStyle = text(formData.get('customStyle'));
  const systemPrompt = text(formData.get('systemPrompt'));
  const storyPreference: StoryPreference = {};
  const length = lengthValue(formData.get('length'));

  if (styleChoice === 'custom') {
    if (customStyle) storyPreference.style = customStyle;
  } else if (styleChoice !== 'default') {
    storyPreference.style = styleChoice;
  }
  if (length) storyPreference.length = length;
  if (systemPrompt) storyPreference.systemPrompt = systemPrompt;

  try {
    await updateStoryPreferenceSettings(storyPreference);
    return redirectTo('/settings/story-style?saved=1', request);
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) return redirectTo('/login', request);
    return redirectTo('/settings/story-style?error=save_failed', request);
  }
}

