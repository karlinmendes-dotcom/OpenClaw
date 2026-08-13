# Vercel env checklist — ARIADNA

Copia esto en **Vercel → Project → Settings → Environment Variables**.  
Marca Production / Preview según corresponda. No subas secretos al repo.

## 1. Firebase (web — públicas)

| Variable | Ejemplo / notas | ¿Obligatoria? |
|----------|-----------------|---------------|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | de Firebase Console → Project settings | Sí |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `ariadna-a765e.firebaseapp.com` | Sí |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `ariadna-a765e` | Sí |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | `ariadna-a765e.firebasestorage.app` | Sí |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | numérico | Sí |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `1:…:web:…` | Sí |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | `G-…` (Analytics; opcional) | No |
| `NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE` | `ariadna` | Sí (DB nombrada) |

## 2. Firebase Admin (servidor — secretas)

| Variable | Notas | ¿Obligatoria? |
|----------|-------|---------------|
| `FIREBASE_SERVICE_ACCOUNT_JSON` | JSON del service account **en base64** (mismo formato que local) | Sí* |
| `FIREBASE_FIRESTORE_DATABASE` | `ariadna` | Sí |
| `FIREBASE_SESSION_DAYS` | `5` (máx. 14) | No |

\* Alternativa: `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` (con `\n` escapados).

## 3. App / URLs

| Variable | Notas | ¿Obligatoria? |
|----------|-------|---------------|
| `NEXT_PUBLIC_APP_URL` | URL canónica prod, p.ej. `https://ariadna-lake.vercel.app` | Sí (emails) |
| `APP_URL` | misma URL si prefieres solo server-side | No |
| `NEXT_PUBLIC_CLARITY_PROJECT_ID` | `y1su5pl9am` (Clarity; opcional, ya hay default en código) | No |

## 4. Twilio Email (secretas)

| Variable | Notas | ¿Obligatoria? |
|----------|-------|---------------|
| `TWILIO_API_KEY_SID` | empieza por `SK…` | Sí si quieres welcome mail |
| `TWILIO_API_KEY_SECRET` | secret de la API Key | Sí si quieres welcome mail |
| `EMAIL_FROM_ADDRESS` | `noreply@augexp.com` (dominio verificado en Twilio) | Sí |
| `EMAIL_FROM_NAME` | `Ariadna` | No |

## 5. LLM / generación (servidor)

Configura al menos un proveedor usable y el default:

| Variable | Notas |
|----------|-------|
| `DEFAULT_MODEL` | p.ej. `openai:gpt-4.1` o el que uses |
| `{PROVIDER}_API_KEY` | según proveedor (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, …) |
| `{PROVIDER}_BASE_URL` / `{PROVIDER}_MODELS` | solo si aplica |

Sin esto, los admins no podrán generar rutas nuevas (learners solo consumen asignadas).

## 6. Opcionales

| Variable | Notas |
|----------|-------|
| `ACCESS_CODE` | capa extra de puerta (además de Firebase); normalmente **no** hace falta en multi-tenant |
| `LOG_LEVEL` | `info` / `debug` |
| `ALLOW_LOCAL_NETWORKS` | **no** en Vercel público |

## 7. Demo subdomain (prospectos)

Misma codebase. Activa demo en un proyecto Vercel aparte **o** en el mismo proyecto solo en el entorno del subdominio.

| Variable | Valor | Notas |
|----------|-------|-------|
| `NEXT_PUBLIC_DEMO_MODE` | `true` | Flag principal (build-time). **No** poner en producción. |
| `DEMO_MODE` | `true` | Opcional server-side (APIs rechazan scene-content/actions index ≥ 2). |

### Cómo adjuntar el subdominio

1. Crea un proyecto Vercel apuntando al mismo repo (recomendado: aislamiento de env) **o** usa el mismo proyecto con un dominio `demo.…`.
2. En ese proyecto/entorno: Domains → añade `demo.tudominio.com` (o el subdominio de Vercel).
3. En Environment Variables de **ese** proyecto/entorno: `NEXT_PUBLIC_DEMO_MODE=true` (+ `DEMO_MODE=true` si quieres el guard de API).
4. Redeploy (las `NEXT_PUBLIC_*` se inlinan en el build).
5. Firebase → Authentication → Authorized domains: añade el host demo.
6. Los prospects necesitan login (cualquier rol, incluido `learner`). No hay guest auto-provisioning.

Comportamiento: outline completo (títulos) → solo **2** diapositivas con contenido/TTS/media → el resto se muestra bloqueado en el sidebar.

---

## Post-deploy (Firebase Console)

- [ ] Authentication → **Authorized domains**: añade el dominio de Vercel (y custom domain si hay).
- [ ] Authentication → Sign-in method: Email/Password ON; Google solo si lo quieres para usuarios ya provisionados.
- [ ] Desplegar rules: `pnpm firebase:deploy-rules` (Firestore DB `ariadna` + Storage).
- [ ] Confirmar que tu usuario admin existe en Auth **y** en Firestore `users/{uid}` con claims (`platform_admin` / `client_admin`).
- [ ] Crear learners solo desde `/admin` → Usuarios (no hay signup público).

## Smoke test rápido

1. Abrir `/login` → no debe haber “Crear cuenta”.
2. Intentar un correo no invitado → mensaje de “no está habilitada”.
3. Login con usuario creado por admin → home con rutas asignadas.
4. Learner: sin settings de IA, sin export, sin selector de idioma.
5. Admin: `/admin` crea usuario → (si Twilio OK) llega welcome mail.
