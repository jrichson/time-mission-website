import { allLocations } from '../data/locations';
import geoAnswerBlocksData from '../data/site/geo-answer-blocks.json';
import { buildLocationsAnswer } from './locations-answer.mjs';
import { activeSiteProfile } from './site-profile';

export type GeoAnswerBlock = {
    heading: string;
    publicPath: string;
    summary?: string;
    text: string;
    textHtml?: string;
};

/**
 * The Locations answer for the active site. On the US site its body is built
 * from location status (see locations-answer.mjs); the EU site keeps its
 * hand-written profile block.
 */
export function locationsAnswerBlock(): GeoAnswerBlock {
    if (activeSiteProfile.id === 'eu') return geoAnswerBlocksData.profiles.eu.locations as GeoAnswerBlock;
    return { ...geoAnswerBlocksData.blocks.locations, ...buildLocationsAnswer(allLocations) };
}

/** Every citation-ready answer block for the active site, in catalog order. */
export function activeGeoAnswerBlocks(): GeoAnswerBlock[] {
    const profileBlocks = activeSiteProfile.id === 'eu' ? geoAnswerBlocksData.profiles.eu : {};
    const merged: Record<string, GeoAnswerBlock> = {
        ...geoAnswerBlocksData.blocks,
        ...profileBlocks,
        locations: locationsAnswerBlock(),
    };
    return Object.values(merged);
}
