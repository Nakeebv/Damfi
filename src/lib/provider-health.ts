import { isNoahLive, noahApi } from "./noah";

export async function checkProviderHealth() {
  const started = Date.now();
  let authState = "Not configured";
  let channelsState = "Not checked";
  if (isNoahLive()) {
    try {
      await noahApi.balances();
      authState = "Authenticated";
    } catch (error) {
      authState = "Failed: " + (error instanceof Error ? error.message : "provider error");
    }
    try {
      await noahApi.sellCountries();
      channelsState = "Reachable";
    } catch (error) {
      channelsState = "Failed: " + (error instanceof Error ? error.message : "provider error");
    }
  }
  return { authState, channelsState, elapsed: Date.now() - started };
}
