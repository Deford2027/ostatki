"""Ачоты: синхронизация в Яндекс Облаке (облачная функция + YDB).
Повторяет ту часть API Supabase, которой пользуется sync.js, поэтому приложение меняет только адрес:
  POST /auth/v1/token?grant_type=password|refresh_token, POST /auth/v1/logout
  GET/POST/PATCH /rest/v1/docs  (?key=eq.X, PATCH с проверкой версии data->>v=eq.V)
  POST /admin/user  (заголовок X-Admin: ADMIN_SECRET) – завести/сменить пароль пользователя
Токены без хранения: подпись HMAC секретом TOKEN_SECRET."""
import base64, hashlib, hmac, json, os, secrets, time, uuid
from urllib.parse import unquote
import ydb, ydb.iam

DB_ENDPOINT, DB_PATH = os.environ['YDB_ENDPOINT'], os.environ['YDB_DATABASE']
TOKEN_SECRET, ADMIN_SECRET = os.environ['TOKEN_SECRET'].encode(), os.environ['ADMIN_SECRET']
ACCESS_TTL, REFRESH_TTL = 3600, 365 * 24 * 3600
CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey,authorization,content-type,prefer,x-admin',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS', 'Access-Control-Max-Age': '3600'}

_pool = None
def pool():
    global _pool
    if _pool is None:
        drv = ydb.Driver(endpoint=DB_ENDPOINT, database=DB_PATH, credentials=ydb.iam.MetadataUrlCredentials())
        drv.wait(fail_fast=True, timeout=10)
        _pool = ydb.QuerySessionPool(drv)
        _pool.execute_with_retries("""
            CREATE TABLE IF NOT EXISTS users (email Utf8, uid Utf8, pass Utf8, created Timestamp, PRIMARY KEY (email));
            CREATE TABLE IF NOT EXISTS docs (uid Utf8, key Utf8, v Utf8, data Utf8, updated Timestamp, PRIMARY KEY (uid, key));""")
    return _pool

def q(sql, params=None):
    res = pool().execute_with_retries(sql, params or {})
    return [dict(r) for rs in res for r in rs.rows]

def resp(code, body=None, extra=None):
    h = dict(CORS, **(extra or {}))
    if body is None: return {'statusCode': code, 'headers': h, 'body': ''}
    h['Content-Type'] = 'application/json'
    return {'statusCode': code, 'headers': h, 'body': json.dumps(body, ensure_ascii=False)}

def b64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def sign(kind, uid, email, ttl):
    p = b64(json.dumps({'k': kind, 'u': uid, 'e': email, 'x': int(time.time()) + ttl}).encode())
    return p + '.' + b64(hmac.new(TOKEN_SECRET, p.encode(), hashlib.sha256).digest())
def check(tok, kind):
    try:
        p, s = tok.split('.')
        if not hmac.compare_digest(s, b64(hmac.new(TOKEN_SECRET, p.encode(), hashlib.sha256).digest())): return None
        d = json.loads(base64.urlsafe_b64decode(p + '=' * (-len(p) % 4)))
        return d if d['k'] == kind and d['x'] > time.time() else None
    except Exception: return None
def session(uid, email):
    return {'access_token': sign('a', uid, email, ACCESS_TTL), 'refresh_token': sign('r', uid, email, REFRESH_TTL),
            'expires_in': ACCESS_TTL, 'token_type': 'bearer', 'user': {'id': uid, 'email': email}}

def hash_pw(pw, salt=None):
    salt = salt or secrets.token_hex(16)
    return 'pbkdf2$%s$%s' % (salt, hashlib.pbkdf2_hmac('sha256', pw.encode(), salt.encode(), 120000).hex())
def pw_ok(pw, stored):
    try: _, salt, _h = stored.split('$'); return hmac.compare_digest(hash_pw(pw, salt), stored)
    except Exception: return False

def get_user(email):
    r = q("DECLARE $e AS Utf8; SELECT uid, pass FROM users WHERE email = $e;", {'$e': (email, ydb.PrimitiveType.Utf8)})
    return r[0] if r else None

def eq_param(qs, name):   # key=eq.X
    v = qs.get(name, '')
    return unquote(v[3:]) if v.startswith('eq.') else None

def handler(event, context):
    m = event.get('httpMethod', 'GET').upper()
    if m == 'OPTIONS': return resp(200)
    pp = (event.get('pathParams') or event.get('pathParameters') or {}).get('proxy')
    path = ('/' + pp) if pp else (event.get('url') or event.get('path') or '/').split('?')[0]
    qs = event.get('queryStringParameters') or {}
    headers = {k.lower(): v for k, v in (event.get('headers') or {}).items()}
    raw = event.get('body') or ''
    if event.get('isBase64Encoded') and raw: raw = base64.b64decode(raw).decode()
    try: body = json.loads(raw) if raw else {}
    except Exception: body = {}

    if path.endswith('/auth/v1/token') and m == 'POST':
        gt = qs.get('grant_type')
        if gt == 'password':
            email = str(body.get('email', '')).strip().lower(); u = get_user(email)
            if not u or not pw_ok(str(body.get('password', '')), u['pass']):
                return resp(400, {'code': 400, 'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'})
            return resp(200, session(u['uid'], email))
        if gt == 'refresh_token':
            d = check(str(body.get('refresh_token', '')), 'r')
            if not d or not get_user(d['e']): return resp(400, {'code': 400, 'error_code': 'refresh_token_not_found'})
            return resp(200, session(d['u'], d['e']))
        return resp(400, {'error_code': 'unsupported_grant_type'})
    if path.endswith('/auth/v1/logout'): return resp(204)

    if path.endswith('/admin/user') and m == 'POST':
        if not hmac.compare_digest(headers.get('x-admin', ''), ADMIN_SECRET): return resp(403, {'error': 'forbidden'})
        email, pw = str(body.get('email', '')).strip().lower(), str(body.get('password', ''))
        if '@' not in email or len(pw) < 6: return resp(400, {'error': 'email/password'})
        u = get_user(email); uid = u['uid'] if u else str(uuid.uuid4())
        q("DECLARE $e AS Utf8; DECLARE $u AS Utf8; DECLARE $p AS Utf8; UPSERT INTO users (email, uid, pass, created) VALUES ($e, $u, $p, CurrentUtcTimestamp());",
          {'$e': (email, ydb.PrimitiveType.Utf8), '$u': (uid, ydb.PrimitiveType.Utf8), '$p': (hash_pw(pw), ydb.PrimitiveType.Utf8)})
        return resp(200, {'email': email, 'uid': uid, 'created': not u})

    if path.endswith('/rest/v1/docs'):
        auth = headers.get('authorization', '')
        d = check(auth[7:] if auth.lower().startswith('bearer ') else '', 'a')
        if not d: return resp(401, {'message': 'JWT expired'})
        uid = d['u']; U = ydb.PrimitiveType.Utf8
        rep = 'return=representation' in headers.get('prefer', '')
        if m == 'GET':
            key = eq_param(qs, 'key')
            if key is None: return resp(200, [{'key': r['key']} for r in q("DECLARE $u AS Utf8; SELECT key FROM docs WHERE uid = $u;", {'$u': (uid, U)})])
            r = q("DECLARE $u AS Utf8; DECLARE $k AS Utf8; SELECT data FROM docs WHERE uid = $u AND key = $k;", {'$u': (uid, U), '$k': (key, U)})
            return resp(200, [{'data': json.loads(r[0]['data'])}] if r else [])
        data = body.get('data') or {}
        v = str(data.get('v', '')); payload = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
        if m == 'POST':
            key = str(body.get('key', ''))
            if not key or not v: return resp(400, {'message': 'key/data.v'})
            try:
                q("DECLARE $u AS Utf8; DECLARE $k AS Utf8; DECLARE $v AS Utf8; DECLARE $d AS Utf8; INSERT INTO docs (uid, key, v, data, updated) VALUES ($u, $k, $v, $d, CurrentUtcTimestamp());",
                  {'$u': (uid, U), '$k': (key, U), '$v': (v, U), '$d': (payload, U)})
            except ydb.issues.PreconditionFailed:
                return resp(409, {'code': '23505', 'message': 'duplicate key'})
            return resp(201, [{'key': key, 'data': data}] if rep else None)
        if m == 'PATCH':
            key, old = eq_param(qs, 'key'), None
            for k_, val in qs.items():
                if k_.replace('%3E', '>').startswith('data->>v'): old = unquote(val[3:]) if val.startswith('eq.') else None
            if key is None or old is None or not v: return resp(400, {'message': 'key/v'})
            r = q("""DECLARE $u AS Utf8; DECLARE $k AS Utf8; DECLARE $o AS Utf8; DECLARE $v AS Utf8; DECLARE $d AS Utf8;
                UPDATE docs SET v = $v, data = $d, updated = CurrentUtcTimestamp() WHERE uid = $u AND key = $k AND v = $o;
                SELECT v FROM docs WHERE uid = $u AND key = $k;""",
                {'$u': (uid, U), '$k': (key, U), '$o': (old, U), '$v': (v, U), '$d': (payload, U)})
            if not r or r[0]['v'] != v: return resp(200, [])      # версия не та – другое устройство успело раньше
            return resp(200, [{'key': key, 'data': data}] if rep else None)
    return resp(404, {'message': 'not found'})
