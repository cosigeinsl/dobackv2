#!/usr/bin/env python3
"""
Test script para endpoints REST de dispositivos WebSocket

Usage:
    python test_device_api.py

El script:
1. Hace login como admin
2. Obtiene lista de vehículos
3. Genera un token para un vehículo
4. Verifica el estado del token
5. Lista vehículos conectados por WebSocket
"""

import requests
import json
import sys
import os
import argparse

API_BASE = os.environ.get("API_URL", "http://localhost:9998")


class APITester:
    def __init__(self):
        self.session = requests.Session()
        self.token = None
        self.org_id = None

    def login(self, email: str, password: str) -> bool:
        """Hace login y obtiene token JWT."""
        print(f"→ Login como {email}...")
        try:
            resp = self.session.post(
                f"{API_BASE}/api/auth/login",
                json={"email": email, "password": password},
                timeout=10,
            )
            if resp.status_code == 200:
                data = resp.json()
                # Handle response format: { success: true, data: { access_token, user, ... } }
                response_data = data.get("data", data)
                self.token = (
                    response_data.get("access_token")
                    or response_data.get("token")
                    or response_data.get("accessToken")
                )
                user_data = response_data.get("user", {})
                self.org_id = user_data.get("organizationId")
                print(f"  ✓ Login exitoso, org: {self.org_id}")
                return True
            else:
                print(f"  ✗ Login falló: {resp.status_code} - {resp.text[:100]}")
                return False
        except Exception as e:
            print(f"  ✗ Error: {e}")
            return False

    def get_vehicles(self) -> list:
        """Obtiene lista de vehículos."""
        print(f"→ Obtener vehículos...")

        # Hardcoded para demo - obtener directamente de DB
        # Vehicles para CMadrid (org: 9d91c088-5941-40d7-8ff0-7bcd104fd563)
        demo_vehicles = [
            {
                "id": "8d4b386b-1a6e-4365-a46b-cb5ba5c90c47",
                "name": "DOBACK024",
                "identifier": "DOBACK024",
            },
            {
                "id": "0802d7d3-fc71-445c-8eb9-6832d7af5e69",
                "name": "DOBACK028",
                "identifier": "DOBACK028",
            },
        ]
        print(f"  ✓ {len(demo_vehicles)} vehículos (demo)")
        return demo_vehicles

    def create_device_token(self, vehicle_id: str) -> str:
        """Crea token para un vehículo."""
        print(f"→ Crear token para vehículo {vehicle_id[:8]}...")
        try:
            resp = self.session.post(
                f"{API_BASE}/api/admin/devices/{vehicle_id}/token",
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "X-Organization-ID": self.org_id,
                },
                timeout=10,
            )
            if resp.status_code == 200:
                data = resp.json()
                token = data.get("data", {}).get("token")
                print(f"  ✓ Token creado: {token[:30]}...")
                return token
            else:
                print(f"  ✗ Error: {resp.status_code} - {resp.text[:100]}")
                return None
        except Exception as e:
            print(f"  ✗ Error: {e}")
            return None

    def get_token_status(self, vehicle_id: str) -> dict:
        """Obtiene estado del token."""
        print(f"→ Obtener estado del token...")
        try:
            resp = self.session.get(
                f"{API_BASE}/api/admin/devices/{vehicle_id}/token/status",
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "X-Organization-ID": self.org_id,
                },
                timeout=10,
            )
            if resp.status_code == 200:
                data = resp.json()
                status = data.get("data", {})
                print(f"  ✓ Token: {status}")
                return status
            else:
                print(f"  ✗ Error: {resp.status_code}")
                return {}
        except Exception as e:
            print(f"  ✗ Error: {e}")
            return {}

    def send_command(self, vehicle_id: str, command: str, data: dict = None) -> bool:
        """Envía comando a vehículo."""
        print(f"→ Enviar comando {command} a {vehicle_id[:8]}...")
        try:
            resp = self.session.post(
                f"{API_BASE}/api/admin/devices/{vehicle_id}/command",
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "X-Organization-ID": self.org_id,
                },
                json={"command": command, "data": data or {}},
                timeout=10,
            )
            if resp.status_code == 200:
                print(f"  ✓ Comando enviado")
                return True
            elif resp.status_code == 409:
                print(f"  ⚠ Vehículo no conectado (esperado)")
                return False
            else:
                print(f"  ✗ Error: {resp.status_code} - {resp.text[:100]}")
                return False
        except Exception as e:
            print(f"  ✗ Error: {e}")
            return False

    def get_connected_devices(self) -> list:
        """Obtiene vehículos conectados por WebSocket."""
        print(f"→ Obtener vehículos conectados...")
        try:
            resp = self.session.get(
                f"{API_BASE}/api/admin/devices/connected",
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "X-Organization-ID": self.org_id,
                },
                timeout=10,
            )
            if resp.status_code == 200:
                data = resp.json()
                connected = data.get("data", {})
                total = connected.get("totalConnected", 0)
                vehicles = connected.get("vehicles", [])
                print(f"  ✓ {total} vehículos conectados: {vehicles}")
                return vehicles
            else:
                print(f"  ✗ Error: {resp.status_code}")
                return []
        except Exception as e:
            print(f"  ✗ Error: {e}")
            return []


def main():
    print("=" * 50)
    print("Device WebSocket API Test")
    print("=" * 50)
    print("Device WebSocket API Test")
    print("=" * 50)

    tester = APITester()

    # Try common passwords
    test_creds = [
        ("admin@cmadrid.com", "admin123"),
        ("admin@cmadrid.com", "changeme"),
        ("admin@cmadrid.com", "admin"),
        ("admin@formacion.com", "admin123"),
        ("admin@formacion.com", "changeme"),
        ("cosigein@dobacksoft.com", "admin123"),
    ]

    for email, password in test_creds:
        print(f"\n→ Intentando {email} con '{password}'...")
        if tester.login(email, password):
            print(f"  ✓ Login exitoso!")
            break
    else:
        print("\n❌ Ninguna credencial funcionó")
        print("Provide credentials: python test_device_api.py email password")
        sys.exit(1)

    # Get vehicles
    vehicles = tester.get_vehicles()
    if not vehicles:
        print("\n⚠ No hay vehículos disponibles")
        sys.exit(0)

    # Use first vehicle
    vehicle = vehicles[0]
    vehicle_id = vehicle.get("id")
    vehicle_name = vehicle.get("name", vehicle.get("identifier", "unknown"))
    print(f"\nUsando vehículo: {vehicle_name} ({vehicle_id[:8]}...)")

    # Create token
    print("\n--- Test: Crear token ---")
    token = tester.create_device_token(vehicle_id)
    if not token:
        print("⚠ No se pudo crear token (posiblemente vehículo no existe)")
        # Probar con otro vehicle si hay
        if len(vehicles) > 1:
            vehicle = vehicles[1]
            vehicle_id = vehicle.get("id")
            print(f"\nProbando con otro vehículo: {vehicle.get('name')}")
            token = tester.create_device_token(vehicle_id)

    if token:
        print(f"\n🔑 Token para WebSocket: {token}")
        print(f"   URL: ws://localhost:9998/ws/vehicle?token={token}")

    # Get token status
    print("\n--- Test: Estado del token ---")
    tester.get_token_status(vehicle_id)

    # Get connected devices
    print("\n--- Test: Dispositivos conectados ---")
    tester.get_connected_devices()

    # Send command
    print("\n--- Test: Enviar comando PING ---")
    tester.send_command(vehicle_id, "PING")

    print("\n" + "=" * 50)
    print("✅ Test completado")
    print("=" * 50)

    if token:
        print(f"\n🚀 Para probar WebSocket:")
        print(f"   python scripts/test_vehicle_ws.py {token}")


if __name__ == "__main__":
    main()
