let drumsBusStore = {}
let instrumentsStore = {}
let effectsStore = {}
let channelsStore = {}

function getDrumsBusStore() {
  return drumsBusStore
}

function setDrumsBusStore(newDrumsBusStore) {
  drumsBusStore = newDrumsBusStore
}

function updateDrumsBusStoreItem(key, value) {
  drumsBusStore[key] = value
}

function getInstrumentsStoreItem(key) {
  return instrumentsStore[key]
}

function updateInstrumentsStoreItem(key, value) {
  instrumentsStore[key] = value
}

function getEffectsStoreItem(key) {
  return effectsStore[key]
}

function updateEffectsStoreItem(key, value) {
  effectsStore[key] = value
}

function getChannelsStoreItem(key) {
  return channelsStore[key]
}

function updateChannelsStoreItem(key, value) {
  channelsStore[key] = value
}

export {
  getDrumsBusStore,
  setDrumsBusStore,
  updateDrumsBusStoreItem,
  //
  getInstrumentsStoreItem,
  updateInstrumentsStoreItem,
  //
  getEffectsStoreItem,
  updateEffectsStoreItem,
  //
  getChannelsStoreItem,
  updateChannelsStoreItem
}
