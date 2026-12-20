#!/bin/bash
# Install a pinned GitHub revision on the original V4 Oracle deployment.
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Use sudo bash deploy/upgrade.sh COMMIT'; exit 1; }
exec 9>/run/studydeck-upgrade.lock
flock -n 9 || exit 1
cd /opt/studydeck
test -x venv/bin/python
test -f /var/lib/studydeck/studio.db
test -f /etc/studydeck.env
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
git clone -q https://github.com/Varshith47/StudyDeck-AI.git "$temp/source"
revision=${1:-}
if [[ $revision == --auto ]]; then
    revision=$(git -C "$temp/source" rev-parse refs/remotes/origin/production)
    if [[ -f .deployed && $(cat .deployed) == "$revision" ]]; then exit 0; fi
fi
[[ $revision =~ ^[0-9a-f]{40}$ ]] || { echo 'Supply the full release SHA'; exit 1; }
git -C "$temp/source" checkout --quiet --detach "$revision"
cd "$temp/source"
for path in services static templates app.py services/review.py static/review.js; do test -e "$path"; done
if find services static templates app.py -type l | grep -q .; then exit 1; fi
if ! cmp -s requirements.txt /opt/studydeck/requirements.txt; then echo 'Dependencies changed. Install manually.'; exit 1; fi
cd /opt/studydeck
if [[ -f .deployed && $(cat .deployed) == "$revision" ]]; then echo 'Already deployed'; exit 0; fi
backup=$(mktemp -d /root/studydeck-before-XXXXXXXX)
echo "Backup directory $backup"
cp -a services static templates app.py "$backup/"
cp -a /etc/studydeck.env "$backup/env"
admin=""
if [[ -t 0 && ! -v INVOCATION_ID ]]; then
    read -rp 'Existing StudyDeck username for admin metrics (Enter skips): ' username
    if [[ -n "$username" ]]; then
        admin=$(venv/bin/python - "$username" <<'PY'
import sys,sqlite3
c=sqlite3.connect('file:/var/lib/studydeck/studio.db?mode=ro',uri=True)
r=c.execute('SELECT id FROM users WHERE name=?',(sys.argv[1].lower(),)).fetchone()
if not r: sys.exit('No matching user. Check spelling.')
print(r[0])
PY
)
    fi
fi
rollback(){
    trap - ERR
    echo 'Restoring previous code'
    systemctl stop studydeck || true
    cp -a "$backup"/{services,static,templates,app.py} .
    cp -a "$backup/env" /etc/studydeck.env
    systemctl start studydeck
    exit 1
}
trap rollback ERR
systemctl stop studydeck
cp -a /var/lib/studydeck "$backup/data"
if [[ -n $admin ]]; then
    sed -i '/^STUDYDECK_ADMIN_ID=/d' /etc/studydeck.env
    printf '\nSTUDYDECK_ADMIN_ID=%s\n' "$admin" >> /etc/studydeck.env
fi
cp -a "$temp/source"/{services,static,templates,app.py} .
systemctl start studydeck
curl -fsS --retry 8 --retry-connrefused --retry-delay 1 http://127.0.0.1:5084/api/config | grep -q '"admin"'
echo "$revision" > .deployed
trap - ERR
echo 'StudyDeck upgraded. Hard refresh the website.'
