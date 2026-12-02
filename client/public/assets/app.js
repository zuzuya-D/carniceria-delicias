const token = localStorage.getItem('token');
if (!token) {
  window.location.href = 'login.html';
}

function cerrarSesion() {
  localStorage.clear();
  window.location.href = 'login.html';
}

document.getElementById('form-venta').addEventListener('submit', async (e) => {
  e.preventDefault();

  // El trabajador que vende se toma del token en la API
  const ventaData = {
    id_local: parseInt(document.getElementById('select-local').value),
    medio_pago: document.getElementById('medio_pago').value,
    tipo_entrega: document.getElementById('tipo_entrega').value,
    tipo_venta: document.getElementById('tipo_venta').value,
    detalles: [
      {
        id_producto: parseInt(document.getElementById('id_producto').value),
        cantidad_kg: parseFloat(document.getElementById('cantidad_kg').value),
        precio_unitario_kg: parseFloat(document.getElementById('precio_unitario').value)
      }
    ]
  };

  try {
    const res = await fetch(`${window.API_URL}/api/ventas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(ventaData)
    });
    if (res.status === 401 || res.status === 403) return cerrarSesion();
    const result = await res.json();
    document.getElementById('mensaje').innerText = result.message || result.error;
  } catch (err) {
    document.getElementById('mensaje').innerText = "Error al conectar con el servidor API";
  }
});

const btnLogout = document.getElementById('btn-logout');
if (btnLogout) btnLogout.addEventListener('click', cerrarSesion);
