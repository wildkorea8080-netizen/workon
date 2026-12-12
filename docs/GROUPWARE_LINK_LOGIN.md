# WORKON 그룹웨어 링크 로그인 — 연동 규격 (그룹웨어 개발자용)

판 1 · 2026-12-11

직원이 그룹웨어에서 WORKON 링크를 누르면, 그룹웨어 **서버**가 직원 정보를 기관 키로 암호화해 링크에 싣습니다.
WORKON은 그 링크를 받아 비밀번호 없이 로그인시킵니다.

- 처음 오는 직원은 동의 화면을 한 번 거친 뒤 계정이 자동으로 만들어집니다(기관 관리자가 '자동 등록'을 켰을 때).
- **일반 직원만** 들어옵니다. 관리자 계정은 이메일·비밀번호로 로그인합니다.
- 링크로 들어온 로그인은 12시간 유지됩니다.

## 1. 준비 (기관 관리자)

1. WORKON 관리자 포털 → 기관 정보 → '그룹웨어 링크 로그인 · 처음 온 직원 자동 등록'으로 갑니다.
2. **링크 키 만들기**를 누릅니다. 키는 43자이고 **한 번만 보입니다**.
3. 키를 그룹웨어 서버 설정에 넣습니다.
   - 메일 본문·메신저로 보내지 마세요.
   - 키를 다시 만들면 옛 키는 곧바로 쓸 수 없게 되니, 그룹웨어 쪽 키도 함께 바꾸세요.
4. 허용 이메일 도메인(예: `kfia.or.kr`)과 부서 짝 표, 대기 부서를 정하고 **켜기**를 체크한 뒤 저장합니다.

## 2. 링크

```
GET https://{WORKON 주소}/api/sso/{기관 경로}/link?t={토큰}
```

- `{기관 경로}`: 관리자 화면에 보이는 링크 주소 그대로입니다(예: `kfia`).
- **링크를 누를 때마다 그룹웨어 서버가 새 토큰을 만들어** 이 주소로 302 이동시킵니다.
  - 토큰은 **3분** 안에 **한 번만** 쓸 수 있습니다.
  - 그래서 게시판·메뉴에 토큰이 박힌 고정 주소를 걸면 안 됩니다. 메뉴에는 그룹웨어 자기 주소(예: `/workon-go`)를 걸고, 그 주소가 토큰을 만들어 넘기게 하세요.

## 3. 토큰

| 항목 | 값 |
|---|---|
| 알고리즘 | AES-256-GCM |
| 키 | 관리자 화면의 43자 글을 **base64url로 풀어 32바이트**로 씁니다 |
| IV | 매번 새 무작위 12바이트 |
| AAD | 기관 경로 글(예: `kfia`)의 UTF-8 바이트 — 다른 기관 주소로 보내면 풀리지 않습니다 |
| 토큰 | base64url(패딩 없음)( `0x01`(1바이트) ‖ IV(12) ‖ 암호문 ‖ 태그(16) ) |

평문은 UTF-8 JSON입니다.

| 칸 | 필수 | 내용 |
|---|---|---|
| `sub` | 예 | 사번 또는 그룹웨어 사용자 ID, 1~100자. **사람마다 바뀌지 않는 값** |
| `email` | 예 | 회사 이메일. 허용 도메인 안이어야 새 계정을 만듭니다 |
| `name` | 예 | 이름, 1~50자 |
| `dept` | 아니오 | 부서 이름, 100자까지. 관리자의 짝 표와 맞으면 그 부서로 넣습니다(대소문자·앞뒤 공백 무시) |
| `title` | 아니오 | 직위(예: 대리), 30자까지. AI가 메일·공문 서명에 씁니다. 직원의 직위 칸이 비어 있을 때만 채웁니다(직원이 '내 정보'에 적은 값은 덮지 않음). 30자를 넘으면 무시 |
| `phone` | 아니오 | 업무 전화(예: 02-1234-5678), 30자까지. `title`과 같은 규칙 |
| `iat` | 예 | 만든 시각, Unix **초**(정수). 서버 시계를 맞춰 두세요 — 180초 넘게 지났거나 60초 넘게 앞서면 거절 |
| `jti` | 예 | 토큰마다 새 무작위 글, `[A-Za-z0-9_-]` 16~64자 |

예:

```json
{"sub":"E1001","email":"hong@kfia.or.kr","name":"홍길동","dept":"총무팀","title":"대리","phone":"02-1234-5678","iat":1765430000,"jti":"q8Zr1x3Vb0aKc7mTn2Lp"}
```

## 4. 예제 코드

### Node.js (WORKON 시험이 이 코드를 그대로 돌려 봅니다)

```js
const crypto = require('crypto');

function makeWorkonToken(keyText, slug, user) {
  const key = Buffer.from(keyText, 'base64url');
  const iv = crypto.randomBytes(12);
  const payload = JSON.stringify({
    sub: user.sub, email: user.email, name: user.name, dept: user.dept,
    title: user.title, phone: user.phone, // 선택 — 없으면 빼도 됩니다
    iat: Math.floor(Date.now() / 1000), jti: crypto.randomBytes(18).toString('base64url'),
  });
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(slug, 'utf8'));
  const enc = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, enc, cipher.getAuthTag()]).toString('base64url');
}
```

아래 다른 언어 예제에는 선택 칸 `title`·`phone`을 적지 않았습니다. 보낼 때는 `dept` 옆에 같은 이름으로 더하세요.

### Java (8 이상)

```java
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;

static String makeWorkonToken(String keyText, String slug, String payloadJson) throws Exception {
    byte[] key = Base64.getUrlDecoder().decode(keyText);
    byte[] iv = new byte[12];
    new SecureRandom().nextBytes(iv);
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
    c.updateAAD(slug.getBytes(StandardCharsets.UTF_8));
    byte[] encWithTag = c.doFinal(payloadJson.getBytes(StandardCharsets.UTF_8)); // 끝 16바이트가 태그
    ByteBuffer out = ByteBuffer.allocate(1 + 12 + encWithTag.length);
    out.put((byte) 1).put(iv).put(encWithTag);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(out.array());
}
// payloadJson: {"sub":..,"email":..,"name":..,"dept":..,"iat":현재 초,"jti":새 무작위 글} — JSON 라이브러리로 만드세요
```

### C# (.NET Core 3.0 이상)

```csharp
using System.Security.Cryptography;
using System.Text;

static string MakeWorkonToken(string keyText, string slug, string payloadJson) {
    byte[] key = Convert.FromBase64String(keyText.Replace('-', '+').Replace('_', '/') + "=");
    byte[] iv = RandomNumberGenerator.GetBytes(12);
    byte[] plain = Encoding.UTF8.GetBytes(payloadJson);
    byte[] enc = new byte[plain.Length];
    byte[] tag = new byte[16];
    using var gcm = new AesGcm(key);
    gcm.Encrypt(iv, plain, enc, tag, Encoding.UTF8.GetBytes(slug));
    byte[] all = new byte[1 + 12 + enc.Length + 16];
    all[0] = 1; iv.CopyTo(all, 1); enc.CopyTo(all, 13); tag.CopyTo(all, 13 + enc.Length);
    return Convert.ToBase64String(all).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
```

### PHP (7.1 이상)

```php
function make_workon_token(string $keyText, string $slug, array $user): string {
    $key = base64_decode(strtr($keyText, '-_', '+/') . '=');
    $iv = random_bytes(12);
    $payload = json_encode([
        'sub' => $user['sub'], 'email' => $user['email'], 'name' => $user['name'], 'dept' => $user['dept'],
        'iat' => time(), 'jti' => rtrim(strtr(base64_encode(random_bytes(18)), '+/', '-_'), '='),
    ], JSON_UNESCAPED_UNICODE);
    $tag = '';
    $enc = openssl_encrypt($payload, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, $slug, 16);
    return rtrim(strtr(base64_encode("\x01" . $iv . $enc . $tag), '+/', '-_'), '=');
}
```

### Python 3 (`cryptography` 패키지)

```python
import base64, json, os, time
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

def make_workon_token(key_text: str, slug: str, user: dict) -> str:
    key = base64.urlsafe_b64decode(key_text + "=")
    iv = os.urandom(12)
    payload = json.dumps({"sub": user["sub"], "email": user["email"], "name": user["name"], "dept": user.get("dept"),
                          "iat": int(time.time()), "jti": base64.urlsafe_b64encode(os.urandom(18)).decode().rstrip("=")},
                         ensure_ascii=False).encode()
    enc_with_tag = AESGCM(key).encrypt(iv, payload, slug.encode())  # 끝 16바이트가 태그
    return base64.urlsafe_b64encode(b"\x01" + iv + enc_with_tag).decode().rstrip("=")
```

## 5. 흔한 실패

| 화면 문구(로그인 화면) | 까닭 |
|---|---|
| 그룹웨어 링크의 유효 시간(3분)이 지났습니다 | `iat`가 오래됨 — 고정 링크를 썼거나 서버 시계가 틀림 |
| 이미 쓴 그룹웨어 링크입니다 | 같은 토큰(같은 `jti`)을 다시 보냄 — 누를 때마다 새로 만들어야 함 |
| 그룹웨어 링크를 확인하지 못했습니다 | 키·기관 경로(AAD)가 다르거나 칸 꼴이 틀림(이메일 꼴, 이름 50자, `jti` 꼴 등) |
| 이 기관은 그룹웨어 링크 로그인을 쓰지 않습니다 | 관리자 화면에서 켜지 않음 |
| 그룹웨어 계정 정보가 WORKON 계정과 맞지 않습니다 | 같은 사번에 다른 이메일, 또는 같은 이메일이 다른 사번에 묶여 있음 — 관리자에게 |
| 관리자 계정은 그룹웨어 링크로 들어올 수 없습니다 | 관리자는 이메일·비밀번호로 |
| 이 기관 계정과 연결된 WORKON 계정이 없습니다 | 등록되지 않은 직원인데 자동 등록(대기 부서)이 꺼져 있음 |
| 허용하지 않은 이메일 도메인 | 자동 등록할 이메일이 허용 도메인 밖 |

## 6. 지켜 주실 것

- 토큰은 **그룹웨어 서버에서** 만드세요. 브라우저 스크립트에 키를 넣으면 안 됩니다.
- 키는 그룹웨어 서버 설정(비밀값 보관소)에만 두고 기록·화면에 남기지 마세요.
- `sub`는 사람마다 바뀌지 않는 값으로 보내세요.
  - WORKON은 sub와 이메일을 함께 묶어 둡니다.
  - 퇴사자 사번을 새 사람에게 다시 주는 경우, 퇴사자 계정이 WORKON에서 탈퇴 처리되어 있어야 새 사람이 들어옵니다.
