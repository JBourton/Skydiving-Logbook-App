'use server'

import { signIn, signOut } from '~/lib/auth'

// Auth.js's signIn() issues the redirect to Entra itself, so these throw a Next redirect rather
// than returning. That's why neither has a return value to check.

export async function signInAction(): Promise<void> {
  await signIn('microsoft-entra-id', { redirectTo: '/' })
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: '/login' })
}
