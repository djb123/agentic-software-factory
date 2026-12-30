// An in-process capability. No serialized value can select this policy.
export const desktopSimulation = Symbol("desktop simulation");
export type SimulationPolicy = typeof desktopSimulation | undefined;
export function untimed(policy: SimulationPolicy) {
  if (policy !== undefined && policy !== desktopSimulation)
    throw new Error("Unknown simulation policy");
  return policy === desktopSimulation;
}
