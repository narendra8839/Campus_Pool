const REPEAT_PAIR_LOOKBACK_DAYS = 30;
const FARE_BAND_RATIO = 1.1;

function getRepeatPairCutoff(now = new Date()) {
  return new Date(
    now.getTime() - REPEAT_PAIR_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
  );
}

function fareSimilarityBand(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) {
    return 'unknown';
  }

  return Math.floor(Math.log(value) / Math.log(FARE_BAND_RATIO));
}

function bookingPairGroupKey(booking) {
  const seats = Math.max(Number(booking.seatsRequested) || 1, 1);
  return `${booking.rideId}:${fareSimilarityBand(
    Number(booking.fareAmount) / seats,
  )}`;
}

function prioritizeNewPairsWithinGroups(
  items,
  recentPeerIds,
  getPeerId,
  getGroupKey,
  shouldPrioritize = () => true,
) {
  const positionsByGroup = new Map();
  items.forEach((item, index) => {
    if (!shouldPrioritize(item)) {
      return;
    }

    const groupKey = getGroupKey(item);
    if (!positionsByGroup.has(groupKey)) {
      positionsByGroup.set(groupKey, []);
    }
    positionsByGroup.get(groupKey).push(index);
  });

  const prioritized = [...items];
  for (const positions of positionsByGroup.values()) {
    const groupItems = positions
      .map((index) => ({
        item: items[index],
        index,
        isRecent: recentPeerIds.has(getPeerId(items[index])),
      }))
      .sort((a, b) => Number(a.isRecent) - Number(b.isRecent) || a.index - b.index);

    positions.forEach((index, groupIndex) => {
      prioritized[index] = groupItems[groupIndex].item;
    });
  }

  return prioritized;
}

module.exports = {
  bookingPairGroupKey,
  fareSimilarityBand,
  getRepeatPairCutoff,
  prioritizeNewPairsWithinGroups,
};
