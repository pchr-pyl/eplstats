import {
  Env,
  authConfigured,
  checkCredentials,
  clearLoginFailures,
  json,
  loginBlocked,
  makeToken,
  readJson,
  recordLoginFailure,
  str,
} from '../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!authConfigured(env)) return json({ error: 'not configured' }, 503);
  if (await loginBlocked(request)) return json({ error: 'too many attempts' }, 429);
  const body = await readJson(request);
  const email = str(body?.email, 200) ?? '';
  const password = str(body?.password, 200) ?? '';
  if (!(await checkCredentials(env, email, password))) {
    await recordLoginFailure(request);
    return json({ error: 'invalid' }, 401);
  }
  await clearLoginFailures(request);
  return json({ token: await makeToken(env) });
};
