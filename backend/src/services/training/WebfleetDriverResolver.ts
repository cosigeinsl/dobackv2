import { DriverIdentityResolver, ResolvedIdentity } from './DriverIdentityResolver';

/**
 * Resolves driver identity via WEBFLEET.connect API.
 * NOT YET IMPLEMENTED — waiting for Webfleet API contract confirmation.
 */
export class WebfleetDriverResolver implements DriverIdentityResolver {
    async resolveByVehicle(_vehicleId: string, _organizationId: string): Promise<ResolvedIdentity | null> {
        throw new Error('WebfleetDriverResolver not yet implemented — pending API contract confirmation with Webfleet');
    }
}
