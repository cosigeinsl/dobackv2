import { PrismaClient } from '@prisma/client';
import { DriverIdentityResolver, ResolvedIdentity } from './DriverIdentityResolver';

export class RfidUidResolver implements DriverIdentityResolver {
    constructor(private prisma: PrismaClient) {}

    // Note: resolveByVehicle is the standard interface contract,
    // but RFID flow resolves by UID, not by vehicle.
    // This resolver needs the uid passed externally (see resolveByUid).
    async resolveByVehicle(_vehicleId: string, _organizationId: string): Promise<ResolvedIdentity | null> {
        // RFID flow cannot resolve by vehicle alone — requires uid.
        // Use resolveByUid() directly for this resolver.
        return null;
    }

    /**
     * Resolve a driver's identity by RFID card UID.
     * Looks up TrainingRfidCard { uid, active: true } → TrainingUser { active: true }.
     * Note: UIDs are globally unique (not per-org), so no organizationId filter is needed here.
     * Returns null if card not found, card is inactive, or associated user is not active.
     */
    async resolveByUid(uid: string): Promise<ResolvedIdentity | null> {
        const card = await this.prisma.trainingRfidCard.findFirst({
            where: { uid, active: true },
            include: { TrainingUser: true },
        });

        if (!card || !card.TrainingUser?.active) {
            return null;
        }

        return {
            user: card.TrainingUser,
            method: 'RFID_UID',
        };
    }
}
