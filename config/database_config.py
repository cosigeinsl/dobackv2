"""
Configuración centralizada para la base de datos PostgreSQL.
IMPORTANTE: Las credenciales deben venir de variables de entorno.
"""
import os

# Configuración de la base de datos
DB_CONFIG = {
    'dbname': os.getenv('DB_NAME', 'DobackSoft_v2_new'),
    'user': os.getenv('DB_USER', 'postgres'),
    'password': os.getenv('DB_PASSWORD', ''),
    'host': os.getenv('DB_HOST', 'localhost'),
    'port': os.getenv('DB_PORT', '5432')
}

# URI de conexión para SQLAlchemy
SQLALCHEMY_DATABASE_URI = f"postgresql://{DB_CONFIG['user']}:{DB_CONFIG['password']}@{DB_CONFIG['host']}:{DB_CONFIG['port']}/{DB_CONFIG['dbname']}"

# Configuración de conexión para psycopg2
def get_connection_params():
    """Retorna los parámetros de conexión para psycopg2"""
    return DB_CONFIG.copy()
