const htmlRequest = (request) => request.headers.get('accept')?.includes('text/html')

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request)

    if (response.status !== 404 || !htmlRequest(request)) return response

    return env.ASSETS.fetch(new Request(new URL('/', request.url), request))
  },
}
