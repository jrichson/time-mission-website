export interface RegistryRoute {
    id: string;
    canonicalPath: string;
    locationAlternate?: string;
    locationCompatibilitySources?: string[];
    externalUrl?: string;
    redirectSources: string[];
    outputFile: string;
    sitemap: boolean;
    status: number;
    siteProfiles?: string[];
}

/** A routes.json row as stored: canonicalPath plus only the fields that differ from the defaults. */
export type RawRegistryRoute = Pick<RegistryRoute, 'canonicalPath'> & Partial<Omit<RegistryRoute, 'canonicalPath'>>;

export interface MachineReadableRoute {
    id: string;
    canonicalPath: string;
    outputFile: string;
    sitemap: boolean;
}

export interface RegistryAlias {
    source: string;
    target: string;
    status: number;
    allowExternal?: boolean;
    externalAllowlistReason?: string;
}

export interface RouteRegistryDocument<R> {
    baseUrl: string;
    _meta: { dynamicLandingPrefix: string };
    machineReadableRoutes: MachineReadableRoute[];
    routes: R[];
    aliases: RegistryAlias[];
}

export type RouteRegistry = RouteRegistryDocument<RegistryRoute>;
export type RawRouteRegistry = RouteRegistryDocument<RawRegistryRoute>;

export const DEFAULT_ROUTE_STATUS: number;
export const DEFAULT_ROUTE_SITEMAP: boolean;
export const DERIVED_ROUTE_FIELDS: string[];
export function routeIdFor(canonicalPath: string): string;
export function routeOutputFileFor(canonicalPath: string): string;
export function defaultRedirectSources(canonicalPath: string): string[];
export function normalizeRoute(raw: RawRegistryRoute): RegistryRoute;
export function minimizeRoute(route: RawRegistryRoute): RawRegistryRoute;
export function normalizeRouteRegistry<T extends { routes?: RawRegistryRoute[] }>(raw: T): Omit<T, 'routes'> & { routes: RegistryRoute[] };
export function minimizeRouteRegistry<T extends { routes?: RawRegistryRoute[] }>(registry: T): Omit<T, 'routes'> & { routes: RawRegistryRoute[] };
export const rawRouteRegistry: RawRouteRegistry;
export const routeRegistry: RouteRegistry;
export default routeRegistry;
