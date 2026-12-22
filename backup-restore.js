// CourtStat Phase 8 — self-contained backup/restore component.
// No network calls: backups are downloaded locally, restores affect this origin only.
(() => {
  'use strict';
  const FORMAT = 'courtstat-backup';
  const VERSION = 1;
  const KEYS = [
    'courtstat_player', 'courtstat_gamelog', 'courtstat_live',
    'courtstat_undo', 'courtstat_goals_v1', 'courtstat_sheets',
    'courtstat_synclog', 'courtstat_synced'
  ];
  const required = KEYS.slice(0, 4);
  const $ = id => document.getElementById(id);
  const status = (message, error = false) => {
    const node = $('backupRestoreStatus');
    if (node) {
      node.textContent = message;
      node.style.color = error ? 'var(--red)' : 'var(--green)';
      node.setAttribute('role', 'status');
    }
  };
  const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const safeName = x => String(x || 'player').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 40);
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  function validate(data) {
    assert(plain(data), 'Backup file must contain an object.');
    assert(data.format === FORMAT && data.version === VERSION, 'This is not a supported CourtStat backup version.');
    assert(plain(data.records), 'Backup records are missing.');
    assert(Object.keys(data.records).every(key => KEYS.includes(key)), 'Backup includes unknown storage keys.');
    assert(required.every(k => Object.prototype.hasOwnProperty.call(data.records, k)), 'Backup is missing player, games, live stats or undo history.');
    for (const [key, value] of Object.entries(data.records)) {
      assert(typeof value === 'string', 'Invalid value for ' + key);
      try { JSON.parse(value); } catch { throw Error('Invalid JSON data in ' + key); }
    }
    const read = key => JSON.parse(data.records[key] || 'null');
    const profile = read(KEYS[0]), games = read(KEYS[1]), live = read(KEYS[2]), undo = read(KEYS[3]);
    assert(plain(profile), 'Player information is invalid.');
    assert(Array.isArray(games), 'Game history must be a list.');
    assert(plain(live), 'Current-game information is invalid.');
    assert(plain(undo) && Array.isArray(undo.stack), 'Undo history is invalid.');
    assert(games.every(g => plain(g) && plain(g.stats) && (!('plays' in g) || Array.isArray(g.plays))), 'Game history has a malformed record.');
    if (data.records['courtstat_goals_v1']) assert(plain(read('courtstat_goals_v1')), 'Goals must be an object.');
    if (data.records['courtstat_sheets']) assert(plain(read('courtstat_sheets')), 'Sheets settings must be an object.');
    if (data.records['courtstat_synclog']) assert(Array.isArray(read('courtstat_synclog')), 'Sync log must be a list.');
    if (data.records['courtstat_synced']) assert(Array.isArray(read('courtstat_synced')), 'Synced game IDs must be a list.');
    return { player: profile, gameCount: games.length, recordedAt: data.exportedAt || 'Unknown' };
  }
  function snapshot() {
    // Capture the exact serialized records, preserving per-play coordinates and unknown future fields.
    const records = {};
    for (const key of KEYS) {
      const value = localStorage.getItem(key);
      if (value !== null) {
        JSON.parse(value); // Detect corrupt local data instead of exporting a misleading backup.
        records[key] = value;
      }
    }
    for (const key of required) if (!(key in records)) {
      // Empty/new installations still get a complete, importable archive.
      const fallback = {
        courtstat_player: {num:'',name:'',pos:'SF',team:'',season:'2025 Season'},
        courtstat_gamelog: [],
        courtstat_live: {pts:0,reb:0,ast:0,stl:0,blk:0,to:0,foul:0,fg2m:0,fg2a:0,fg3m:0,fg3a:0,ftm:0,fta:0},
        courtstat_undo: {stack:[],byType:{'2':[],'3':[],ft:[],other:[]},period:''}
      };
      records[key] = JSON.stringify(fallback[key]);
    }
    return {format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), records};
  }
  function download(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = filename;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  window.courtstatDownloadBackup = () => {
    try {
      const data = snapshot(), info = validate(data);
      const stamp = new Date().toISOString().slice(0, 10);
      download(data, 'courtstat-' + safeName(info.player.name) + '-' + stamp + '.json');
      status('Backup created. Save this file somewhere safe; it contains player data and Sheets configuration.');
    } catch (error) { status('Backup failed: ' + error.message, true); }
  };
  window.courtstatPreviewRestore = async input => {
    const file = input.files?.[0];
    if (!file) return;
    $('backupRestoreApply').disabled = true;
    window.courtstatPendingRestore = null;
    try {
      assert(file.size <= 25 * 1024 * 1024, 'Backup file is larger than the 25 MB limit.');
      const raw = JSON.parse(await file.text());
      const info = validate(raw);
      window.courtstatPendingRestore = raw;
      $('backupRestoreApply').disabled = false;
      status('Ready: ' + (info.player.name || 'Unnamed player') + ' · ' + info.gameCount +
        ' saved games · backed up ' + info.recordedAt + '. Restore will REPLACE local data on this test site.');
    } catch (error) { status('Cannot restore: ' + error.message, true); }
    input.value = '';
  };
  window.courtstatApplyRestore = () => {
    const backup = window.courtstatPendingRestore;
    if (!backup) return status('Choose a valid backup file first.', true);
    try {
      const info = validate(backup);
      if (!confirm('Replace ALL CourtStat local data on this site with the backup for ' +
        (info.player.name || 'this player') + '?\n\n' +
        'Your current local games, live stats, goals and Sheets sync settings will be replaced. ' +
        'This does NOT edit Google Sheets. Download a backup of current data first.')) return;
      // Snapshot first; if a browser quota exception occurs, undo every local write.
      const before = {};
      for (const key of KEYS) before[key] = localStorage.getItem(key);
      try {
        // Write non-destructively first, then remove absent keys, then reload the app.
        for (const [key, value] of Object.entries(backup.records)) localStorage.setItem(key, value);
        for (const key of KEYS) if (!(key in backup.records)) localStorage.removeItem(key);
      } catch (failure) {
        for (const [key, value] of Object.entries(before)) {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        }
        throw failure;
      }
      window.courtstatPendingRestore = null;
      // Browser storage is isolated by origin. Nothing is sent to the Sheets endpoint.
      location.reload();
    } catch (error) { status('Restore failed: ' + error.message, true); }
  };
})();
