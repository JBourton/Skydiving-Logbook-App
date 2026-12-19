// Vercel serves every production deployment on a URL of its own too, like
// skydiving-logbook-<hash>-<team>.vercel.app, & that's where the Vercel dashboard's Visit button & the
// GitHub repo's Deployments link go. Auth.js builds the sign-in callback from whichever host the visit
// arrived on, & Entra only knows the production domain, so signing in from one of those URLs fails with
// AADSTS50011. Rather than register every deployment with Entra (impossible, they're endless), the
// proxy sends production visits on any other host to the production domain.
//
// Previews keep their own URLs. They run on sample data with no sign-in, & VERCEL_PROJECT_PRODUCTION_URL
// is set on them too, which is why VERCEL_ENV has to say production as well.

type RequestLocation = { host: string; pathname: string; search: string }
type DeploymentEnvironment = { vercelEnv: string | undefined; productionHost: string | undefined }

export function deploymentEnvironment(): DeploymentEnvironment {
  return { vercelEnv: process.env.VERCEL_ENV, productionHost: process.env.VERCEL_PROJECT_PRODUCTION_URL }
}

/** Where a production visit on the wrong host should go, keeping its path & query, or null to let it be. */
export function canonicalProductionUrl(location: RequestLocation, environment: DeploymentEnvironment): URL | null {
  if (environment.vercelEnv !== 'production' || !environment.productionHost) return null
  if (location.host === environment.productionHost) return null
  return new URL(`${location.pathname}${location.search}`, `https://${environment.productionHost}`)
}
