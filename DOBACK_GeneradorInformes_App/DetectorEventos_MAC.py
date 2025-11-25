import os
import pandas as pd
import tkinter as tk
from tkinter import filedialog, messagebox, scrolledtext

COLUMNA_SI = 15
UMBRAL = 0.60
REPETICIONES_MIN = 5

def analizar_archivo(ruta, columna_si, umbral, repeticiones_min):
    try:
        df = pd.read_csv(ruta, sep=r'\s+', header=None, encoding='utf-8', engine='python')
        si_values = df.iloc[:, columna_si].astype(float)
        bajos = (si_values < umbral).sum()
        return bajos >= repeticiones_min, bajos
    except Exception as e:
        return None, str(e)

class InterfazAnalizador:
    def __init__(self, root):
        self.root = root
        self.root.title("Analizador de Eventos DOBACK")
        self.root.minsize(900, 700)
        self.root.configure(bg="#ECECEC")

        try:
            self.root.lift()
            self.root.attributes('-topmost', True)
            self.root.after_idle(self.root.attributes, '-topmost', False)
        except Exception:
            pass

        self.archivos_seleccionados = []
        self.columna_si = tk.IntVar(value=COLUMNA_SI)
        self.umbral = tk.DoubleVar(value=UMBRAL)
        self.repeticiones_min = tk.IntVar(value=REPETICIONES_MIN)

        self.crear_interfaz()

    def crear_interfaz(self):
        # === CONFIGURACIÓN ===
        frame_config = tk.LabelFrame(self.root, text="Configuración", font=("Arial", 12, "bold"),
                                     bg="#ECECEC", padx=10, pady=10)
        frame_config.pack(fill=tk.X, padx=20, pady=10)

        tk.Label(frame_config, text="Columna SI (índice):", bg="#ECECEC").grid(row=0, column=0, sticky="w", padx=5, pady=5)
        tk.Spinbox(frame_config, from_=0, to=100, textvariable=self.columna_si, width=10).grid(row=0, column=1, padx=5)

        tk.Label(frame_config, text="Umbral:", bg="#ECECEC").grid(row=0, column=2, sticky="w", padx=5, pady=5)
        tk.Spinbox(frame_config, from_=0.0, to=1.0, increment=0.01, textvariable=self.umbral, width=10).grid(row=0, column=3, padx=5)

        tk.Label(frame_config, text="Repeticiones mínimas:", bg="#ECECEC").grid(row=0, column=4, sticky="w", padx=5, pady=5)
        tk.Spinbox(frame_config, from_=1, to=100, textvariable=self.repeticiones_min, width=10).grid(row=0, column=5, padx=5)

        # === ARCHIVOS ===
        frame_archivos = tk.LabelFrame(self.root, text="Archivos a analizar", font=("Arial", 12, "bold"),
                                       bg="#ECECEC", padx=10, pady=10)
        frame_archivos.pack(fill=tk.BOTH, expand=True, padx=20, pady=10)

        botones = tk.Frame(frame_archivos, bg="#ECECEC")
        botones.pack(pady=10)

        tk.Button(botones, text="Seleccionar Archivos", command=self.seleccionar_archivos, width=20).pack(side=tk.LEFT, padx=10)
        tk.Button(botones, text="Limpiar Lista", command=self.limpiar_lista, width=20).pack(side=tk.LEFT, padx=10)
        tk.Button(botones, text="Analizar", command=self.analizar_archivos, bg="#4CAF50", fg="white", width=20).pack(side=tk.LEFT, padx=10)

        self.etiqueta_archivos = tk.Label(frame_archivos, text="Archivos seleccionados: 0", bg="#ECECEC")
        self.etiqueta_archivos.pack()

        lista_frame = tk.Frame(frame_archivos)
        lista_frame.pack(fill=tk.BOTH, expand=True, padx=10, pady=10)
        lista_frame.pack_propagate(False)

        self.lista_archivos = tk.Listbox(lista_frame, height=8, font=("Courier", 10))
        self.lista_archivos.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        scroll = tk.Scrollbar(lista_frame, command=self.lista_archivos.yview)
        scroll.pack(side=tk.RIGHT, fill=tk.Y)
        self.lista_archivos.config(yscrollcommand=scroll.set)

        # === RESULTADOS ===
        frame_resultados = tk.LabelFrame(self.root, text="Resultados del análisis", font=("Arial", 12, "bold"),
                                         bg="#ECECEC", padx=10, pady=10)
        frame_resultados.pack(fill=tk.BOTH, expand=True, padx=20, pady=10)

        self.texto_resultados = scrolledtext.ScrolledText(frame_resultados, height=12, wrap=tk.WORD,
                                                          font=("Courier", 10), bg="white", fg="black")
        self.texto_resultados.pack(fill=tk.BOTH, expand=True)
        self.texto_resultados.insert(tk.END, "Los resultados aparecerán aquí después de analizar los archivos...\n")
        self.texto_resultados.config(state=tk.DISABLED)

    def seleccionar_archivos(self):
        archivos = filedialog.askopenfilenames(title="Seleccionar archivos", filetypes=[("Archivos de texto", "*.txt")])
        if archivos:
            self.archivos_seleccionados = list(archivos)
            self.actualizar_lista()

    def limpiar_lista(self):
        self.archivos_seleccionados.clear()
        self.actualizar_lista()
        self.texto_resultados.config(state=tk.NORMAL)
        self.texto_resultados.delete(1.0, tk.END)
        self.texto_resultados.insert(tk.END, "Los resultados aparecerán aquí después de analizar los archivos...\n")
        self.texto_resultados.config(state=tk.DISABLED)

    def actualizar_lista(self):
        self.lista_archivos.delete(0, tk.END)
        for archivo in self.archivos_seleccionados:
            self.lista_archivos.insert(tk.END, os.path.basename(archivo))
        self.etiqueta_archivos.config(text=f"Archivos seleccionados: {len(self.archivos_seleccionados)}")

    def analizar_archivos(self):
        if not self.archivos_seleccionados:
            messagebox.showwarning("Advertencia", "Selecciona al menos un archivo para analizar.")
            return

        self.texto_resultados.config(state=tk.NORMAL)
        self.texto_resultados.delete(1.0, tk.END)
        self.texto_resultados.insert(tk.END, "=== ANALIZANDO ARCHIVOS ===\n\n")
        self.root.update_idletasks()

        resultados = []
        for ruta in self.archivos_seleccionados:
            nombre = os.path.basename(ruta)
            flag, info = analizar_archivo(ruta, self.columna_si.get(), self.umbral.get(), self.repeticiones_min.get())
            if flag is None:
                resultados.append((nombre, 0, False, info))
            else:
                resultados.append((nombre, info, flag, None))

        self.texto_resultados.insert(tk.END, "=== RESULTADOS ===\n\n")
        for nombre, rep, flag, err in resultados:
            if err:
                self.texto_resultados.insert(tk.END, f"{nombre:50s} | ❌ ERROR: {err}\n")
            else:
                estado = "✅ INTERESANTE" if flag else "—"
                self.texto_resultados.insert(tk.END, f"{nombre:50s} | Repeticiones <{self.umbral.get():.2f}: {rep:5d} | {estado}\n")

        self.texto_resultados.insert(tk.END, "\n" + "=" * 70 + "\n")
        self.texto_resultados.insert(tk.END, "=== ARCHIVOS INTERESANTES ===\n")
        for n, r, f, e in resultados:
            if f and not e:
                self.texto_resultados.insert(tk.END, f"  → {n}\n")
        self.texto_resultados.config(state=tk.DISABLED)
        messagebox.showinfo("Análisis completado", f"Se analizaron {len(resultados)} archivo(s).")

def main():
    root = tk.Tk()
    app = InterfazAnalizador(root)
    root.mainloop()

if __name__ == "__main__":
    main()