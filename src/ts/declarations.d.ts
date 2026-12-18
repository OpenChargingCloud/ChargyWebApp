declare module "*.css";
declare module "*.scss";

declare module "*.jsonl?raw" {
    const source: string;
    export default source;
}
declare module "leaflet.awesome-markers";

declare const __CHARGY_GUI_SHA512__: string;
declare const __CHARGY_CORE_SHA512__: string;
declare const __CHARGY_PACKAGE_METADATA__: unknown;
declare const __CHARGY_ALLOW_INSECURE_TRANSPORTS__: boolean;
declare const __CHARGY_ALLOW_PRIVATE_NETWORK_TRANSPORTS__: boolean;
declare const __CHARGY_STANDIN_VERIFICATION_SERVICE__: boolean;
declare const __CHARGY_COMMIT__: string | null;
declare const __CHARGY_GUI_VERSION__: string | null;
