// CTKL-01 (PR #427, API CI run 47561491614): the compile-time contract between a smoke-only transport substitute and the
// production class it stands in for. The smoke composes the REAL application services over these adapters; it used to
// hand each adapter to them through `as unknown as`, which hid an adapter that no longer matched its class - the smoke
// then failed at run time with "this.data.listSessionContextReadingIds is not a function" after Task 6 added that read.
//
// An adapter now declares `implements A2Port<Class, Outside>`: EVERY public member of the production class, with the
// production signature, except the ones it names as outside the A2 path. The smoke runs under type-checking ts-node,
// so a new production member the adapter does not reproduce is a compile error, never a hidden runtime gap. Each member
// named outside is installed as a loud refusal, so a production path the smoke was not built for fails by its name.

/** The public surface of a production class (`keyof` drops private and protected members). */
export type PublicSurface<T> = { [K in keyof T]: T[K] };

/** What an adapter must implement: the class's whole public surface less the members it names as outside the A2 path. */
export type A2Port<T, Outside extends keyof T = never> = Omit<PublicSurface<T>, Outside>;

/** The adapter as the production type it reproduces; members outside the A2 path refuse by name if ever reached. */
export function productionPort<T>() {
  return <Outside extends keyof T>(adapter: A2Port<T, Outside>, outside: readonly Outside[]): T => {
    for (const member of outside) {
      Object.defineProperty(adapter, member, {
        value: () => { throw new Error(`A2_SMOKE_OUTSIDE_PATH: ${String(member)} is not reproduced by this smoke`); },
      });
    }
    return adapter as unknown as T;
  };
}
