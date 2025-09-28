// monitor-service.js
const express = require('express');
const { exec } = require('child_process');
const fs = require('fs-extra');
const path = require('path');

const app = express();
const MONITOR_PORT = 4000;

async function handleLogout(clientId, puerto) {
    try {
        console.log(`Iniciando proceso de limpieza para cliente ${clientId} en puerto ${puerto}`);
        
        // Usamos el puerto directamente para construir el nombre del servicio
        exec(`pm2 stop indexV10_${puerto}`, { windowsHide: true }, async (error, stdout, stderr) => {
            if (error) {
                console.error(`Error al detener PM2: ${error}`);
                return;
            }
            
            console.log(`Servicio WhatsApp detenido en PM2`);
            
            try {
                await new Promise(resolve => setTimeout(resolve, 2000));
                
                const sessionPath = path.join(__dirname, 'sessions', clientId);
                await fs.remove(sessionPath);
                console.log(`Sesión ${clientId} eliminada correctamente`);
                
                // Usamos el puerto para reiniciar el servicio específico
                exec(`pm2 start indexV10_${puerto}`, { windowsHide: true }, (error, stdout, stderr) => {
                    if (error) {
                        console.error(`Error al reiniciar PM2: ${error}`);
                        return;
                    }
                    console.log(`Servicio WhatsApp reiniciado en PM2`);
                });
                
            } catch (error) {
                console.error('Error durante la limpieza:', error);
            }
        });
    } catch (error) {
        console.error('Error en handleLogout:', error);
    }
}

app.post('/handle-logout', express.json(), async (req, res) => {
    const { clientId, puerto } = req.body;
    
    if (!clientId || !puerto) {
        return res.status(400).json({ error: 'clientId y puerto son requeridos' });
    }
    
    await handleLogout(clientId, puerto);
    res.json({ message: 'Proceso de limpieza iniciado' });
});

app.listen(MONITOR_PORT, () => {
    console.log(`Servicio de monitoreo ejecutándose en puerto ${MONITOR_PORT}`);
});