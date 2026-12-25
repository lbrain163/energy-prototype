#!/usr/bin/env bash
# Run as the unprivileged Docker operator. Only deploy a reviewed, exact commit.
set -euo pipefail
umask 077
export ROOT="${ROOT:-/opt/energy-prototype}"
export EDGE_NETWORK="${EDGE_NETWORK:?Set EDGE_NETWORK to the existing HTTPS gateway network}"
export APP_UID=$(id -u) APP_GID=$(id -g)
export REVISION="${1:?Pass the full reviewed main commit ID}"
[[ "$REVISION" =~ ^[0-9a-f]{40}$ ]] || exit 2
mkdir -p "$ROOT"/{cache/maven,cache/npm,data,releases,secrets}
cd "$ROOT"
exec 9>.publish.lock
flock -n 9
test -f secrets/ontology.properties || touch secrets/ontology.properties
remote=https://github.com/lbrain163/energy-prototype.git
if ! test -d git/.git; then
  git init -q -b main git
  git -C git remote add origin "$remote"
fi
[[ "$(git -C git remote get-url origin)" = "$remote" ]] || exit 3
export GIT_TERMINAL_PROMPT=0
timeout 180 git -C git fetch --no-recurse-submodules --no-tags origin refs/heads/main
[[ "$(git -C git rev-parse 'FETCH_HEAD^{commit}')" = "$REVISION" ]] || {
  echo 'GitHub main 已变更，请重新核对提交。' >&2
  exit 4
}
git -C git merge --ff-only FETCH_HEAD
stage=$(mktemp -d "$ROOT/cache/build.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
git -C git archive "$REVISION" | tar -xf - -C "$stage"
export RELEASE="$ROOT/releases/$REVISION"
if [[ ! -d "$RELEASE" ]]; then
  build=(docker run --rm --user "$APP_UID:$APP_GID" --cap-drop=ALL
         --security-opt=no-new-privileges --cpus=2 --memory=1400m
         -e HOME=/tmp -v "$stage:/src" -w /src)
  "${build[@]}" -v "$ROOT/cache/npm:/cache" node:22-alpine sh -ec \
    'npm ci --prefer-offline --cache /cache --no-audit --no-fund && npm run build'
  "${build[@]}" -v "$ROOT/cache/maven:/cache" -e MAVEN_CONFIG=/tmp/.m2 \
    maven:3.9.9-eclipse-temurin-17 mvn -Dmaven.repo.local=/cache -B -ntp -f backend/pom.xml package
  cd "$stage"
  mkdir -p release/app/{.run,reference,frontend-vue}
  touch release/app/.run/ontology.properties
  cp -R shared frontend-html index.html backend/target/energy.jar release/app/
  cp reference/catalog.json release/app/reference/
  cp -R frontend-vue/dist release/app/frontend-vue/
  cp deploy/compose.yaml release/
  mv release "$RELEASE"
  cd "$ROOT"
fi
previous=$(readlink -f current || true)
launch() {
  RELEASE="$1" REVISION="$(basename "$1")" docker compose -f "$1/compose.yaml" up -d --wait --wait-timeout 100
}
if ! launch "$RELEASE"; then
  if test -f "$previous/compose.yaml" && [[ "$previous" != "$RELEASE" ]]; then
    launch "$previous"
  fi
  exit 5
fi
ln -sfn "$RELEASE" current
echo "Deployed $REVISION"
