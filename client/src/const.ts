import { IS_DEMO_MODE } from "./demo/config";

export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/** デモモードのログイン画面（Manus OAuth の代わりにデモユーザーを選ぶ） */
export const DEMO_LOGIN_PATH = "/demo-login";

// Generate login URL at runtime so redirect URI reflects the current origin.
export const getLoginUrl = () => {
  if (IS_DEMO_MODE) return DEMO_LOGIN_PATH;

  const oauthPortalUrl = import.meta.env.VITE_OAUTH_PORTAL_URL;
  if (!oauthPortalUrl) {
    console.warn("VITE_OAUTH_PORTAL_URL is not defined. Login functionality will not work.");
    return "#";
  }

  const appId = import.meta.env.VITE_APP_ID;
  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  const state = btoa(redirectUri);

  const url = new URL(`${oauthPortalUrl}/app-auth`);
  url.searchParams.set("appId", appId);
  url.searchParams.set("redirectUri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("type", "signIn");

  return url.toString();
};
