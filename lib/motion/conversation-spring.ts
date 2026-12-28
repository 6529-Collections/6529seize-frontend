// Entry always starts at rest. Sample the spatial spring once so the web
// layout doesn't need Motion's spring generator. The phone navigation test
// regenerates these values. Interactive releases still use live velocity.
const samples = [
  0, 0.01973, 0.0696, 0.1382, 0.21705, 0.29998, 0.38262, 0.46199, 0.53619,
  0.60409, 0.66517, 0.71933, 0.76675, 0.8078, 0.84298, 0.87284, 0.89797,
  0.91891, 0.93624, 0.95044, 0.96198, 0.97127, 0.97869, 0.98455, 0.98912,
  0.99265, 0.99534, 0.99735, 0.99881, 1,
] as const;

export const CONVERSATION_SPRING = {
  samples,
  duration: (samples.length - 1) * 8,
} as const;
