#!/usr/bin/env python3
"""
Test script para Vehicle WebSocket (/ws/vehicle)

Usage:
    python test_vehicle_ws.py <token>

El script:
1. Genera datos mock de GPS, STABILITY, ROTATIVO
2. Se conecta al WebSocket y envía los datos
3. Recibe ACKs del servidor
4. Imprime estadísticas

Ejemplo:
    python test_vehicle_ws.py dbt_abc123def456
"""

import sys
import json
import time
import random
import threading
import argparse
from datetime import datetime

try:
    import websocket
except ImportError:
    print("ERROR: websocket-client no instalado.")
    print("Install: pip install websocket-client")
    sys.exit(1)


class VehicleSimulator:
    """Simula un vehículo enviando datos por WebSocket."""

    def __init__(self, ws_url: str, token: str):
        self.ws_url = f"{ws_url}?token={token}"
        self.ws = None
        self.connected = False
        self.packets_sent = 0
        self.packets_received = 0
        self.errors = 0

        # GPS mock
        self.lat = 40.416775  # Madrid
        self.lon = -3.703790

        # Stability mock
        self.ax = random.uniform(-0.5, 0.5)
        self.ay = random.uniform(-0.5, 0.5)
        self.az = random.uniform(9.5, 10.5)

    def connect(self) -> bool:
        """Conecta al WebSocket."""
        try:
            print(f"Conectando a {self.ws_url[:60]}...")
            self.ws = websocket.create_connection(
                self.ws_url, timeout=10, ping_interval=30, ping_timeout=5
            )
            self.connected = True
            print("✓ Conectado!")
            return True
        except Exception as e:
            print(f"✗ Error conectando: {e}")
            self.connected = False
            return False

    def disconnect(self):
        """Desconecta del WebSocket."""
        if self.ws:
            try:
                self.ws.close()
            except:
                pass
        self.connected = False
        print("Desconectado")

    def send_gps(self):
        """Envia paquete GPS."""
        # Simular movimiento
        self.lat += random.uniform(-0.0001, 0.0001)
        self.lon += random.uniform(-0.0001, 0.0001)
        speed = random.uniform(0, 80)
        heading = random.uniform(0, 360)

        msg = {
            "type": "GPS",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "data": {
                "lat": round(self.lat, 7),
                "lon": round(self.lon, 7),
                "alt": random.uniform(600, 700),
                "speed": round(speed, 2),
                "heading": round(heading, 1),
                "hdop": random.uniform(0.5, 2.0),
                "satellites": random.randint(5, 12),
                "fix": 1,
            },
        }
        self._send(msg)

    def send_stability(self):
        """Envia paquete de estabilidad."""
        msg = {
            "type": "STABILITY",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "data": {
                "ax": round(random.uniform(-1, 1), 3),
                "ay": round(random.uniform(-1, 1), 3),
                "az": round(random.uniform(9, 11), 3),
                "gx": round(random.uniform(-10, 10), 2),
                "gy": round(random.uniform(-10, 10), 2),
                "gz": round(random.uniform(-10, 10), 2),
                "roll": round(random.uniform(-5, 5), 2),
                "pitch": round(random.uniform(-3, 3), 2),
                "yaw": round(random.uniform(0, 360), 1),
                "si": round(random.uniform(0, 1.5), 3),
                "accmag": round(random.uniform(9, 11), 2),
            },
        }
        self._send(msg)

    def send_rotativo(self, status: int = None):
        """Envia estado rotativo."""
        if status is None:
            status = random.choice([0, 1])
        msg = {
            "type": "ROTATIVO",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "data": {"status": status},
        }
        self._send(msg)

    def send_heartbeat(self):
        """Envia heartbeat."""
        msg = {
            "type": "HEARTBEAT",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "data": {},
        }
        self._send(msg)

    def _send(self, msg: dict):
        """Envía mensaje y cuenta."""
        if not self.connected:
            return

        try:
            self.ws.send(json.dumps(msg))
            self.packets_sent += 1
        except Exception as e:
            self.errors += 1
            print(f"Error enviando: {e}")

    def receive(self, timeout: float = 0.5):
        """Recibe mensajes (ACKs, comandos)."""
        if not self.connected or not self.ws:
            return

        self.ws.settimeout(timeout)
        try:
            response = self.ws.recv()
            if response:
                msg = json.loads(response)
                self.packets_received += 1
                return msg
        except websocket.WebSocketTimeoutException:
            pass
        except Exception as e:
            self.errors += 1
        return None

    def run_test(self, duration_sec: int = 30, gps_interval: float = 1.0):
        """Ejecuta test durante N segundos."""
        print(f"\nIniciando test por {duration_sec} segundos...")
        print(f"GPS cada {gps_interval}s, STABILITY/ROTATIVO cada 5s")
        print("-" * 50)

        start_time = time.time()
        last_gps = 0
        last_stability = 0

        while time.time() - start_time < duration_sec:
            elapsed = time.time() - start_time

            # GPS cada gps_interval segundos
            if elapsed - last_gps >= gps_interval:
                self.send_gps()
                last_gps = elapsed

            # Stability cada 5 segundos
            if elapsed - last_stability >= 5:
                self.send_stability()
                self.send_rotativo()
                last_stability = elapsed

            # Heartbeat cada 30 segundos
            if int(elapsed) % 30 == 0 and int(elapsed) > 0:
                self.send_heartbeat()

            # Recibir ACKs
            ack = self.receive(timeout=0.1)
            if ack:
                t = ack.get("type", "UNKNOWN")
                d = ack.get("data", {})
                print(
                    f"  ← {t}: {d.get('receivedAt', '')[:19] if d.get('receivedAt') else ''}"
                )

            time.sleep(0.1)

        print("-" * 50)
        print(f"\n📊 Resultados:")
        print(f"   Paquetes enviados: {self.packets_sent}")
        print(f"   ACKs recibidos:   {self.packets_received}")
        print(f"   Errores:          {self.errors}")
        print(f"   Duración:         {duration_sec}s")

        if self.packets_received > 0:
            ack_rate = (self.packets_received / self.packets_sent) * 100
            print(f"   ACK rate:         {ack_rate:.1f}%")

        return {
            "sent": self.packets_sent,
            "received": self.packets_received,
            "errors": self.errors,
        }


def main():
    parser = argparse.ArgumentParser(description="Test Vehicle WebSocket")
    parser.add_argument("token", help="Device token (e.g., dbt_abc123...)")
    parser.add_argument(
        "--url", default="ws://localhost:9998/ws/vehicle", help="WebSocket URL"
    )
    parser.add_argument(
        "--duration", type=int, default=30, help="Test duration in seconds"
    )
    parser.add_argument(
        "--gps-interval",
        type=float,
        default=1.0,
        help="GPS sending interval in seconds",
    )

    args = parser.parse_args()

    print("=" * 50)
    print("Vehicle WebSocket Test")
    print("=" * 50)

    sim = VehicleSimulator(args.url, args.token)

    if not sim.connect():
        sys.exit(1)

    try:
        # Recibir mensaje de bienvenida
        welcome = sim.receive(timeout=5)
        if welcome:
            print(f"Bienvenida: {welcome}")

        # Ejecutar test
        results = sim.run_test(args.duration, args.gps_interval)

    finally:
        sim.disconnect()

    # Exit code
    if results["errors"] > results["sent"] * 0.1:  # >10% errores
        sys.exit(1)
    sys.exit(0)


if __name__ == "__main__":
    main()
