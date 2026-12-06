// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6, workstream C; migration 0227): the probe that tells an earlier verifier whether
// 0227 is applied - and therefore that v4 of the reply-context read (0218) is retired from every role. Its body is
// unchanged; an earlier verifier keeps proving it by calling it as its owner under the person's own claims (0227's own
// verifier proves v5, the one read path, and that v5 equals v4 without a query).

// One row, one boolean column `v5`: whether 0227's read exists.
export const SUPPLY_READ_PROBE = "SELECT to_regprocedure('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)') IS NOT NULL AS v5";

/**
 * v4 as the person: as authenticated where it is granted; by its owner under the person's claims where 0227 retired it
 * (the same rows: v4 derives the caller from the claims, SECURITY DEFINER either way).
 */
export function readV4AsPerson(rt, v4Retired) {
  return async (who, fn, args) => {
    if (!v4Retired) return rt.call(who, fn, args);
    await rt.asRole('postgres', who);
    const params = args.map((_, i) => `$${i + 1}`).join(', ');
    const out = await rt.rows(`SELECT * FROM ${fn.replace(/\(.*$/u, '')}(${params})`, args);
    await rt.asRole('postgres');
    return out;
  };
}
