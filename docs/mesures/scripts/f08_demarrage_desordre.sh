#!/usr/bin/env bash
# F-08 : rétablissement après un démarrage dans le désordre (API avant MongoDB)
# Usage : f08_demarrage_desordre.sh <dossier_app> <label v0|v1> <dossier_sortie> <délai_s>
set -u
APP_DIR="$1"; LABEL="$2"; OUT="$3"; DELAY="${4:-5}"
TAG="${LABEL}_delai${DELAY}s"
mkdir -p "$OUT"
now() { python3 -c 'import time; print(time.time())'; }
elapsed() { python3 -c "import time; print(round(time.time()-$1,1))"; }
probe() {
  curl -s -m 15 -X POST http://localhost:3000/api/auth/login \
    -H 'content-type: application/json' \
    -d '{"email":"probe@example.com","password":"Passw0rd!"}'
}

# 1. arrêter l'API éventuelle et MongoDB
PIDS=$(lsof -ti tcp:3000); [ -n "$PIDS" ] && kill $PIDS; sleep 1
docker stop mongo-v0 >/dev/null

# 2. démarrer l'API seule (MongoDB arrêté)
cd "$APP_DIR"
PORT=3000 \
MONGO_URI='mongodb://localhost:27017/gestion_pfe_v0?replicaSet=rs0' \
JWT_SECRET=test_secret_v0 JWT_ACCESS_EXPIRES_IN=15m JWT_REFRESH_EXPIRES_IN=7d \
BCRYPT_SALT_ROUNDS=10 NODE_ENV=test \
node server.js > "$OUT/api_${TAG}_F08.log" 2>&1 &
echo $! > "$OUT/api_${LABEL}.pid"

# 3. attendre le délai, puis démarrer MongoDB et mesurer (limite : 300 s)
sleep "$DELAY"
t0=$(now)
docker start mongo-v0 >/dev/null
RESULT="pas de rétablissement après 300 s ; redémarrage manuel de l'API nécessaire"
: > "$OUT/F-08_${TAG}_trace.txt"
while [ "$(python3 -c "import time; print(int(time.time()-$t0))")" -le 300 ]; do
  out=$(probe)
  echo "$(elapsed "$t0") s : $out" | tee -a "$OUT/F-08_${TAG}_trace.txt"
  if echo "$out" | grep -q "Invalid email or password"; then
    RESULT="rétablissement en $(elapsed "$t0") s"
    break
  fi
  sleep 5
done

echo "F-08 ${LABEL} (MongoDB démarré ${DELAY} s après l'API) : ${RESULT}" | tee "$OUT/F-08_${TAG}.txt"
grep -E "Connected to DB|DB connection error|Server is running" "$OUT/api_${TAG}_F08.log" | tee -a "$OUT/F-08_${TAG}.txt"