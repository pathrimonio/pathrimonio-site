import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PROJECT_ROLES,
  findProjectRole,
  isProjectOwner,
  projectRoleLabel,
  withProjectRoleTabs
} from '../src/lib/portal/projectRoles.js';

const members = [
  { projectId: 'sihay', userId: 'U-2', role: 'developer' },
  { projectId: 'pathway', userId: 'U-2', role: 'viewer' },
  { projectId: 'sihay', userId: 'U-9', role: 'owner' }
];

test('el rol en el proyecto activo se busca por el id del portal o el de Auth', () => {
  assert.equal(findProjectRole({ projectMembers: members, projectId: 'sihay', portalUserId: 'U-2' }), 'developer');
  assert.equal(findProjectRole({ projectMembers: members, projectId: 'pathway', authUserId: 'U-2' }), 'viewer');
  assert.equal(findProjectRole({ projectMembers: members, projectId: 'crearticulo', portalUserId: 'U-2' }), null);
  assert.equal(findProjectRole({ projectMembers: members, projectId: 'all', portalUserId: 'U-2' }), null);
  assert.equal(findProjectRole({ projectMembers: members, projectId: 'sihay' }), null);
});

test('solo el desarrollador suma las vistas técnicas de su proyecto', () => {
  const base = ['actors', 'stories'];
  assert.deepEqual(withProjectRoleTabs(base, 'developer'), ['actors', 'stories', 'agentTasks', 'architecture', 'dataModel', 'files']);
  assert.equal(withProjectRoleTabs(base, 'editor'), base);
  assert.equal(withProjectRoleTabs(base, 'owner'), base);
  assert.equal(withProjectRoleTabs(base, null), base);
  assert.deepEqual(withProjectRoleTabs(['files'], 'developer').filter((tab) => tab === 'files'), ['files']);
});

test('es dueño quien figura en la ficha del proyecto o tiene el rol owner', () => {
  assert.equal(isProjectOwner({ project: { owner_email: 'Ana@Cliente.com' }, email: 'ana@cliente.com' }), true);
  assert.equal(isProjectOwner({ project: { owner_email: 'ana@cliente.com' }, email: 'otra@x.com' }), false);
  assert.equal(isProjectOwner({ project: {}, email: 'otra@x.com', projectRole: 'owner' }), true);
  assert.equal(isProjectOwner({ project: {}, email: 'otra@x.com', projectRole: 'editor' }), false);
  assert.equal(isProjectOwner({ project: null, email: '' }), false);
});

test('los cuatro roles tienen nombre visible', () => {
  assert.deepEqual(PROJECT_ROLES, ['owner', 'developer', 'editor', 'viewer']);
  assert.equal(projectRoleLabel('developer'), 'Desarrollador');
  assert.equal(projectRoleLabel('viewer'), 'Consulta');
});

test('la migración cierra la lectura pública, quita al editor la gestión de miembros y acepta invitaciones', () => {
  const sql = fs.readFileSync(new URL('../supabase/migrations/20261219000100_colaboradores_por_proyecto.sql', import.meta.url), 'utf8');
  for (const table of ['actors', 'business_flows', 'business_rules', 'data_models', 'files', 'file_records', 'interfaces',
    'project_architecture_artifacts', 'project_members', 'project_tree_nodes', 'stories']) {
    assert.ok(sql.includes(`'${table}'`), `falta ${table} en el cierre de lectura`);
  }
  for (const table of ['projects', 'story_criteria', 'data_model_attributes', 'interface_roles', 'interface_data_usage']) {
    assert.match(sql, new RegExp(`drop policy if exists read_all on public\\.${table};`));
  }
  assert.doesNotMatch(sql, /to anon[^;]*using \(true\)/i);
  assert.match(sql, /check \(role in \('owner', 'editor', 'developer', 'viewer'\)\)/);
  assert.match(sql, /can_manage_project_members[\s\S]*?coalesce\(public\.is_portal_staff\(\) or public\.is_project_owner\(target_project_id\), false\)/);
  assert.match(sql, /can_manage_project_members\(target_project_id\) is not true/);
  assert.match(sql, /after insert on public\.portal_users/);
  assert.match(sql, /grant execute on function public\.public_project_directory\(\) to anon, authenticated/);
  assert.match(sql, /revoke all on function public\.invite_project_member\(text, text, text\) from public, anon/);
});

test('cada cuerpo de función de la migración abre y cierra sus comillas $$', () => {
  const sql = fs.readFileSync(new URL('../supabase/migrations/20261219000100_colaboradores_por_proyecto.sql', import.meta.url), 'utf8');
  const withoutComments = sql.replace(/--.*$/gm, '');
  assert.equal((withoutComments.match(/\$\$/g) || []).length % 2, 0, 'hay un $$ sin pareja');
  assert.doesNotMatch(withoutComments, /(^|[^$])\$;/m, 'hay un cierre "$;" que debería ser "$$;"');
  const functions = withoutComments.match(/create or replace function/g) || [];
  const bodies = withoutComments.match(/as \$\$[\s\S]*?\$\$;/g) || [];
  assert.equal(bodies.length, functions.length);
});
