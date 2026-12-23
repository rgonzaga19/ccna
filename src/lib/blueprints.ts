import { blueprintSchema, type Blueprint, type BlueprintVersion, type Topic } from './schemas';
import v20Raw from '../data/blueprints/v2.0.json';
import v11Raw from '../data/blueprints/v1.1.json';

export const blueprints: Record<BlueprintVersion, Blueprint> = {
  'v2.0': blueprintSchema.parse(v20Raw),
  'v1.1': blueprintSchema.parse(v11Raw),
};

export const blueprintList: Blueprint[] = [blueprints['v2.0'], blueprints['v1.1']];

export function getBlueprint(version: BlueprintVersion): Blueprint {
  return blueprints[version];
}

/** Every valid topic ID for a blueprint: topics like "3.3" plus subtopics like "3.3.c". */
export function validTopicIds(bp: Blueprint): Set<string> {
  const ids = new Set<string>();
  for (const topic of bp.topics) {
    ids.add(topic.id);
    for (const sub of topic.subtopics ?? []) ids.add(sub.id);
  }
  return ids;
}

/** Top-level topics with an "effective weight" = domain weight split evenly across topics. */
export function topicWeightShares(bp: Blueprint): { topic: Topic; weight: number }[] {
  const out: { topic: Topic; weight: number }[] = [];
  for (const domain of bp.domains) {
    const prefix = domain.id.split('.')[0];
    const topics = bp.topics.filter((t) => t.id.split('.')[0] === prefix);
    if (topics.length === 0) continue;
    const share = domain.weight / topics.length;
    for (const topic of topics) out.push({ topic, weight: share });
  }
  return out;
}
