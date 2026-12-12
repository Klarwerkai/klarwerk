import { buildApp, buildServices } from "../../services/app/src/build-app";

export type App = ReturnType<typeof buildApp>;
export type Kopf = Record<string, string>;

export async function flaeche(): Promise<{ app: App; admin: Kopf }> {
  const app = buildApp(buildServices());
  await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { name: "Pedi", email: "pedi@klarwerk.test", password: "secret123" },
  });
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "pedi@klarwerk.test", password: "secret123" },
  });
  return { app, admin: { authorization: `Bearer ${(login.json() as { token: string }).token}` } };
}
