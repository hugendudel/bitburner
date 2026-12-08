export const settings = {
  homeRamReserved: 100,
  homeRamReservedBase: 20,
  homeRamExtraRamReserved: 20,
  homeRamBigMode: 64,
  minSecurityLevelOffset: 1,
  maxMoneyMultiplier: 0.9,
  minSecurityWeight: 100,
  mapRefreshInterval: 24 * 60 * 60 * 1000,
  maxWeakenTime: 30 * 60 * 1000,
  keys: {
    serverMap: 'BB_SERVER_MAP',
  },
  changes: {
    hack: 0.002,
    grow: 0.004,
    weaken: 0.05,
  },
  maxPlayerServers: 25,
  gbRamCost: 110000,
  maxGbRam: 1048576,
  minGbRam: 64,
  totalMoneyAllocation: 0.9,
  actions: {
    BUY: 'buy',
    UPGRADE: 'upgrade',
  },
}

export function getItem(key) {
  const item = localStorage.getItem(key)
  return item ? JSON.parse(item) : undefined
}

export function setItem(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

export function localeHHMMSS(ms = 0) {
  if (!ms) ms = new Date().getTime()
  return new Date(ms).toLocaleTimeString()
}

export function getPlayerDetails(ns) {
  let portHacks = 0
  const hackPrograms = ['BruteSSH.exe', 'FTPCrack.exe', 'relaySMTP.exe', 'HTTPWorm.exe', 'SQLInject.exe']
  hackPrograms.forEach((hackProgram) => {
    if (ns.fileExists(hackProgram, 'home')) portHacks++
  })
  return {
    hackingLevel: ns.getHackingLevel(),
    portHacks,
  }
}

export function createUUID() {
  let dt = new Date().getTime()
  let uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (dt + Math.random() * 16) % 16 | 0
    dt = Math.floor(dt / 16)
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
  return uuid
}

// vim: set ft=javascript :
