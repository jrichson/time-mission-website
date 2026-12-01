import type { LocationRecord } from '../data/locations';

type LocationFaqSource = Pick<LocationRecord, 'faqs'>;
type LocationFaqItem = { q: string; a: string };

export const purchaseTermsFaqQuestion = 'What are the purchase terms and conditions?';

function isLocationFaqItem(value: unknown): value is LocationFaqItem {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof (value as LocationFaqItem).q === 'string' &&
        typeof (value as LocationFaqItem).a === 'string'
    );
}

export function locationPurchaseTermsFaq(location: LocationFaqSource): LocationFaqItem | null {
    for (const item of location.faqs) {
        if (isLocationFaqItem(item) && item.q === purchaseTermsFaqQuestion) return item;
    }

    return null;
}
