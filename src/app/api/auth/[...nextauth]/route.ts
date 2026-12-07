import { handlers } from '~/lib/auth'

// Auth.js owns every route under /api/auth: the sign-in redirect, the Entra callback, sign-out
// and the session endpoint. ARCHITECTURE §5 step 3 is the callback this handles.
export const { GET, POST } = handlers
