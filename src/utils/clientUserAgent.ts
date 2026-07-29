import { Platform } from "react-native";

import { name, version } from "../../package.json";

export interface ClientUserAgent {
  sdk: string;
  sdk_version: string;
  lang: string;
  platform: string;
  environment: string;
  os: string;
  os_version: string;
  device_model: string;
}

function getDeviceModel(): string {
  if (Platform.OS === "android") {
    const constants = Platform.constants as { Model?: string } | undefined;
    return constants?.Model ?? "";
  }
  if (Platform.OS === "ios") {
    const iosPlatform = Platform as typeof Platform & { isPad?: boolean };
    return iosPlatform.isPad ? "iPad" : "iPhone";
  }
  return "";
}

export function buildDefaultClientUserAgent(): ClientUserAgent {
  return {
    sdk: name,
    sdk_version: version,
    lang: "javascript",
    platform: "react-native",
    environment: "",
    os: Platform.OS,
    os_version: String(Platform.Version ?? ""),
    device_model: getDeviceModel(),
  };
}
