# API con token Bearer (JWT)

Login con usuario y contraseña que devuelve un **token**. Todas las demás rutas de la API
exigen ese token en el header `Authorization: Bearer <token>`.

## 1. Instalar

```bash
npm install
cp .env.example .env      # en Windows: copy .env.example .env
npm start
```

Edite `.env` y ponga una `JWT_SECRET` larga y propia.

## 2. Estructura

```
src/
├── server.js               # Arranque. Aquí se protegen todas las rutas /api
└── auth/
    ├── auth.routes.js      # POST /login, POST /registro, GET /perfil
    ├── auth.middleware.js  # verificarToken (lee y valida el Bearer)
    └── usuarios.js         # <<< ADAPTE ESTE ARCHIVO A SU BASE DE DATOS
```

## 3. Cómo usarlo

### Obtener el token
```http
POST /api/auth/login
Content-Type: application/json

{ "usuario": "admin", "password": "admin123" }
```
Respuesta:
```json
{ "token_type": "Bearer", "access_token": "eyJhbGciOi...", "expires_in": "1h" }
```

### Consumir cualquier API protegida
```http
GET /api/productos
Authorization: Bearer eyJhbGciOi...
```

| Situación              | Respuesta |
|------------------------|-----------|
| Sin header             | 401 `Token no enviado` |
| Token alterado/falso   | 401 `Token inválido` |
| Token vencido          | 401 `Token expirado` → volver a hacer login |
| Rol sin permiso        | 403 |

**Postman:** pestaña *Authorization* → Type *Bearer Token* → pegar el `access_token`.

**Frontend (fetch):**
```js
const r = await fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ usuario, password }),
});
const { access_token } = await r.json();
localStorage.setItem('token', access_token);

// luego, en cada petición:
fetch('/api/productos', {
  headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
});
```

## 4. Integrarlo en SU proyecto

1. Copie la carpeta `src/auth/` a su proyecto e instale: `npm i jsonwebtoken bcryptjs dotenv`.
2. En `usuarios.js` cambie las funciones para consultar **su** tabla de usuarios
   (la contraseña se guarda **hasheada** con bcrypt, nunca en texto plano).
3. En su `server.js`/`app.js`, en este orden:
   ```js
   app.use('/api/auth', require('./auth/auth.routes'));        // público
   app.use('/api', require('./auth/auth.middleware').verificarToken); // todo lo demás protegido
   app.use('/api/clientes', require('./routes/clientes.routes'));
   ```
4. Dentro de cualquier ruta protegida tiene los datos del usuario en `req.usuario`
   (`id`, `usuario`, `rol`).
5. Para restringir por rol:
   ```js
   const { permitirRoles } = require('./auth/auth.middleware');
   router.delete('/:id', permitirRoles('admin'), eliminarCliente);
   ```

### Tabla sugerida (MySQL)
```sql
CREATE TABLE usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  rol VARCHAR(20) NOT NULL DEFAULT 'usuario'
);
```

## 5. Aplicación de gestión de gastos

La aplicación de este proyecto utiliza Supabase/PostgreSQL y las tablas existentes
`usuarios`, `categorias`, `gastos` e `ingresos`. No es necesario crear tablas nuevas.
La estructura esperada es:

- `usuarios`: `id`, `usuario`, `password_hash`, `rol`
- `categorias`: `id`, `nombre`, `descripcion`, `id_usuario`
- `gastos`: `id`, `descripcion`, `valor`, `fecha`, `id_usuario`, `id_categoria`
- `ingresos`: `id`, `concepto`, `valor`, `fecha`, `id_usuario`

Configura en `.env` `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y una `JWT_SECRET`
propia. No publiques el archivo `.env`.

### Aislar las categorías por cuenta

Antes de usar la gestión de categorías, ejecuta una vez
[`supabase/aislar-categorias-por-usuario.sql`](./supabase/aislar-categorias-por-usuario.sql)
en el SQL Editor de Supabase. La migración agrega `categorias.id_usuario`, crea copias
individuales de las categorías antiguas para cada cuenta que ya las usa y actualiza sus
gastos para apuntar a la copia de su propietario. Las categorías antiguas sin gastos quedan
sin asignar y no se muestran; asígnalas a una cuenta manualmente si quieres conservarlas.

Desde entonces, el backend lista, modifica y elimina categorías únicamente cuando
`categorias.id_usuario` corresponde al usuario del token. La base también verifica que un
gasto solo pueda referenciar una categoría de la misma cuenta.

Inicia la aplicación con `npm start` y abre `http://localhost:3000`. El frontend permite
registrarse, iniciar sesión, crear y editar gastos, ajustar o eliminar ingresos, administrar
categorías y consultar un resumen mensual. Todas las rutas de gestión requieren
`Authorization: Bearer <access_token>`.

### Endpoints protegidos

Las respuestas de las listas tienen la forma `{ "datos": [...] }`. Los recursos individuales
se devuelven bajo la propiedad `gasto`, `ingreso` o `categoria`.

| Método | Ruta | Función |
|---|---|---|
| GET | `/api/categorias` | Listar categorías |
| POST | `/api/categorias` | Crear categoría (`nombre`, `descripcion` opcional) |
| PUT | `/api/categorias/:id` | Actualizar nombre o descripción |
| DELETE | `/api/categorias/:id` | Eliminar categoría; responde 409 si tiene gastos asociados |
| POST | `/api/gastos` | Crear gasto (`descripcion`, `valor`, `id_categoria`, `fecha` opcional) |
| GET | `/api/gastos` | Ver gastos del usuario autenticado |
| GET | `/api/gastos/categoria/:id_categoria` | Buscar gastos por categoría |
| GET | `/api/gastos/:id` | Ver detalle de un gasto |
| PUT | `/api/gastos/:id` | Actualizar los campos enviados del gasto |
| DELETE | `/api/gastos/:id` | Eliminar un gasto propio |
| GET | `/api/ingresos` | Ver ingresos del usuario autenticado |
| POST | `/api/ingresos` | Crear ingreso (`concepto`, `valor`, `fecha` opcional) |
| PUT | `/api/ingresos/:id/sumar` | Sumar `valor` al ingreso |
| PUT | `/api/ingresos/:id/descontar` | Descontar `valor` del ingreso |
| DELETE | `/api/ingresos/:id` | Eliminar un ingreso propio |

En la lista de Postman, “crear un nuevo gasto” aparece como GET. La ruta de creación se
implementa como POST porque GET se reserva para consultar información.

Ejemplo para crear un gasto:
```http
POST /api/gastos
Authorization: Bearer <access_token>
Content-Type: application/json

{ "descripcion": "Supermercado", "valor": 45000, "id_categoria": 1 }
```
