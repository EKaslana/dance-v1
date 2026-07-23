type DeploymentLocation = {
  pathname: string
  search: string
  hash: string
}

export function shouldUseHashRouter(baseUrl: string) {
  return baseUrl !== '/'
}

export function getCanonicalBrowserUrl(location: DeploymentLocation) {
  if (!location.hash.startsWith('#/')) {
    return null
  }

  return `${location.hash.slice(1)}${location.search}`
}

export function normalizeBrowserDeploymentPath() {
  const canonicalUrl = getCanonicalBrowserUrl(window.location)

  if (canonicalUrl) {
    window.history.replaceState(window.history.state, '', canonicalUrl)
  }
}
