// R3 WP2: one synthetic Shared World of any size, written directly (its triggers off), for measuring and proving how it is read. No real text.
// Every place has one message as its source. The fourth of each hundred is one the second member may not see (its message is not theirs).
import { randomUUID } from 'node:crypto';

export async function largeSharedWorld({ q, replica, first, second, places }) {
  const w = randomUUID();
  await replica(async () => {
    await q("UPDATE public.users SET name = CASE id WHEN $1::uuid THEN 'Mona' ELSE 'Omar' END, login_id = 'sf' || left(replace(id::text, '-', ''), 12) WHERE id IN ($1, $2)", [first, second]);
    await q("INSERT INTO public.shared_worlds (id, lifecycle, phase, birth_basis, born_at) VALUES ($1, 'ACTIVE', 'STANDARD', 'ACCEPTED_INVITATION', now() - interval '900 days')", [w]);
    await q("INSERT INTO public.shared_world_membership_episodes (id, world_id, user_id, joined_at) SELECT gen_random_uuid(), $1::uuid, u, now() - interval '900 days' FROM unnest(ARRAY[$2::uuid, $3]::uuid[]) u", [w, first, second]);
    await q(`CREATE TEMP TABLE shared_seed ON COMMIT DROP AS SELECT n, gen_random_uuid() AS said, gen_random_uuid() AS place, gen_random_uuid() AS said_item, gen_random_uuid() AS place_item,
      now() - interval '800 days' + n * interval '2 minutes' AS at FROM generate_series(1, $1::integer) n`, [places]);
    await q(`INSERT INTO public.shared_world_history_items (id, world_id, occurred_at, authority_requirement_mode, availability_state, availability_revision, registered_at)
      SELECT x.id, $1::uuid, x.at, 'NO_HUMAN_APPROVAL_REQUIRED', 'AVAILABLE', 1, x.at FROM (SELECT said_item AS id, at FROM shared_seed UNION ALL SELECT place_item, at + interval '1 minute' FROM shared_seed) x`, [w]);
    await q(`INSERT INTO public.shared_world_history_item_baseline_viewers (history_item_id, user_id)
      SELECT i.id, u FROM (SELECT n, said_item AS id, true AS said FROM shared_seed UNION ALL SELECT n, place_item, false FROM shared_seed) i CROSS JOIN unnest(ARRAY[$1::uuid, $2]::uuid[]) u WHERE NOT (i.said AND u = $2::uuid AND i.n % 100 = 4)`, [first, second]);
    await q(`INSERT INTO public.shared_world_materials (id, world_id, history_item_id, material_kind, producer_kind, body_form, author_user_id, established_at)
      SELECT said, $1::uuid, said_item, 'HUMAN_TEXT', 'HUMAN', 'TEXT', $2::uuid, at FROM shared_seed UNION ALL SELECT place, $1::uuid, place_item, 'QANDEEL_ANALYSIS', 'QANDEEL', 'TEXT', NULL, at + interval '1 minute' FROM shared_seed`, [w, first]);
    await q("INSERT INTO public.shared_world_text_material_bodies (material_id, body_form, body_text) SELECT said, 'TEXT', 'رسالة ' || n FROM shared_seed UNION ALL SELECT place, 'TEXT', 'معنى ' || n FROM shared_seed");
    await q("INSERT INTO public.shared_world_material_dependencies (id, world_id, dependency_kind, target_material_id, target_established_at, source_material_id, source_established_at) SELECT gen_random_uuid(), $1::uuid, 'MATERIAL_DEPENDENCY', place, at + interval '1 minute', said, at FROM shared_seed", [w]);
    await q(`INSERT INTO shared_semantic_private.semantic_places (material_id, world_id, pass_command_id, place_ordinal, interpretation_contract, primary_themes, secondary_themes, semantic_region, spatial_contract, layout_version, coordinate_scheme, world_x, world_y, committed_at)
      SELECT place, $1::uuid, gen_random_uuid(), 1, 'SHARED_SEMANTIC_INTERPRETATION_V2', ARRAY['home'], ARRAY[]::text[], 'home', 'SHARED_SPATIAL_PLACEMENT_V2', 'v2', 'QANDEEL_SHARED_FIELD_V1', (n % 70) * 300000, (n / 70) * 300000, at + interval '1 minute' FROM shared_seed`, [w]);
    await q("INSERT INTO shared_semantic_private.semantic_place_attributions (material_id, world_id, nature, absent_holder_label, hedged, standing) SELECT place, $1::uuid, 'VIEW', NULL, false, 'CURRENT' FROM shared_seed", [w]);
    await q("INSERT INTO shared_semantic_private.semantic_place_people (material_id, world_id, person_role, user_id) SELECT place, $1::uuid, 'HOLDER', $2::uuid FROM shared_seed", [w, first]);
  });
  await q('ANALYZE public.shared_world_history_items, public.shared_world_history_item_baseline_viewers, public.shared_world_materials, public.shared_world_text_material_bodies, public.shared_world_material_dependencies');
  return w;
}
