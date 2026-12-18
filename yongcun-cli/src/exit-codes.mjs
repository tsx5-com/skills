export const EXIT_OK = 0
export const EXIT_BUSINESS = 1
export const EXIT_AUTH = 2
export const EXIT_CONNECTION = 3

/** @param {string | undefined} code */
export function mapBridgeErrorToExitCode(code) {
  if (code === 'UNAUTHORIZED' || code === 'FORBIDDEN') {
    return EXIT_AUTH
  }
  return EXIT_BUSINESS
}
