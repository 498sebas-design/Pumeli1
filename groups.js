const fs = require('fs');
const path = require('path');

const GROUPS_FILE = path.join(__dirname, 'pumeli-groups.json');

const DEFAULT_GROUPS = {
  groups: [],
  ungrouped: []
};

function getGroups() {
  try {
    if (fs.existsSync(GROUPS_FILE)) {
      return JSON.parse(fs.readFileSync(GROUPS_FILE, 'utf8'));
    }
  } catch (e) {}
  return DEFAULT_GROUPS;
}

function saveGroups(data) {
  fs.writeFileSync(GROUPS_FILE, JSON.stringify(data, null, 2));
}

module.exports = { getGroups, saveGroups };