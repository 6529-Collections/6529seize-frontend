// Museum publication/study checks already allow this background shell fetch
// failure (PR #3602). Keep the optional host exact; this is not a global
// allowance, and HTTP errors still fail the separate response assertions.
export const MUSEUM_SETTINGS_FETCH_ERROR_PATTERN =
  /^Failed to fetch seize settings TypeError: Failed to fetch(?: \(api\.6529\.io\))?(?:\n|$)/u;

// The site's Permissions-Policy denies motion sensors to every frame. A
// generative work running in its sandboxed frame may ask for one; the
// browser refuses and logs this. Any other sensor or console error fails.
export const MUSEUM_SENSOR_POLICY_ERROR_PATTERN =
  /^Permissions policy violation: (?:accelerometer|gyroscope|magnetometer) is not allowed in this document\.$/u;
