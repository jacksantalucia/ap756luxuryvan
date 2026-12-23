'use client';

// The homepage's Thai Journey with other scenes, only at /lab/journey.
import type { JourneyStop } from '@/lib/journey';
import { HUA_HIN_BRIGHT } from './JourneyHuaHinBright';
import { KHAO_YAI_BRIGHT } from './JourneyKhaoYai';
import ThaiClassic from './ThaiClassic';
import { JOURNEY_ART } from './ThaiJourney';

const BRIGHT = { ...JOURNEY_ART, khaoyai: KHAO_YAI_BRIGHT, huahin: HUA_HIN_BRIGHT };

/** Khao Yai and Hua Hin in full sun. */
export const JourneyBright = ({ stops }: { stops?: JourneyStop[] }) => <ThaiClassic stops={stops} art={BRIGHT} />;
