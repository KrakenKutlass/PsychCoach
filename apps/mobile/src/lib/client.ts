import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { PsychCoachApi, type TokenStore } from "./api";

const TOKEN_KEY = "psycoach.session-token";

/** Token kept in the Android Keystore-backed secure store, never in AsyncStorage. */
export const secureTokenStore: TokenStore = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY),
  set: async (token) => {
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};

export const API_URL: string =
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? "http://10.0.2.2:3000";

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

export const api = new PsychCoachApi({
  baseUrl: API_URL,
  tokenStore: secureTokenStore,
  onUnauthorized: () => unauthorizedHandler?.(),
});
