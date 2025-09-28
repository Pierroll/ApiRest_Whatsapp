const { Client, List, Buttons, LocalAuth } = require('whatsapp-web.js');
const { MessageMedia, ClientInfo, Location } = require('whatsapp-web.js');
const axios = require('axios');
const unzipper = require('unzipper');
const util = require('util');
const stream = require('stream');
const pipeline = util.promisify(stream.pipeline);
const path = require('path');
const fs = require('fs');
const AdmZip = require("adm-zip");
var qrcode= require("qrcode-terminal");

const getStandardResponsePost = async (status, message, data) => {
    return {
        status: ""+status,
        message: message,
        data: data
    }
}
const WhatsappAnlusoft = {
    async cerrar(browserP, client, body, rutaAbsolutaKeyPath, url_notificacion, bot) {
        console.log(url_notificacion);
        //console.log(JSON.stringify(body));
        if (url_notificacion) {
            var response_end_ = await axios.post(url_notificacion, { "op": "qr", "qr": "SE DESCONECTA" }).then((res) => {
                return getStandardResponsePost(0, "OK", res.data);
            }).catch(err => {
                return getStandardResponsePost(1, err, {});
            });
        }
        if (client) {
            console.log(bot + "CLOSE CLIENT")
            await client.destroy();
        }
        if (browserP) {
            console.log(bot + "CLOSE BROWKSER")
            await (await browserP).close();
        }
        if (body.carga_session) {
            var nombre_archivo_key = (body.carga_session).substring((body.carga_session).lastIndexOf("/") + "/".length, (body.carga_session).length);
            console.log(nombre_archivo_key.replace("session-", "").replace(".zip", ""));
            nombre_archivo_key = nombre_archivo_key.replace(".zip", "")
            const rutaAbsolutaKey = path.resolve(rutaAbsolutaKeyPath, nombre_archivo_key);
            fs.rmSync(rutaAbsolutaKey, { recursive: true, force: true });
            if (!body.local) {
                fs.rmSync(rutaAbsolutaKey + ".zip", { recursive: true, force: true });
            }
            /*
            fs.readdir(rutaAbsolutaKeyPath, function (err, archivos) {
                if (err) {
                onError(err);
                return;
                }
                console.log("FIN "+archivos);
            });*/
        }
        if (body.graba_session) {
            console.log(bot + "SE GRABA SESSION");
            const zip = new AdmZip();
            const outputFile = path.resolve(rutaAbsolutaKeyPath, "session-" + body.graba_session + ".zip");
            console.log(path.resolve(rutaAbsolutaKeyPath, "session-" + body.graba_session));
            if (fs.existsSync(path.resolve(rutaAbsolutaKeyPath, "session-" + body.graba_session))) {
                console.log(bot + "EXISTE 11111");
                var files = fs.readdirSync(path.resolve(rutaAbsolutaKeyPath));
                //console.log(files);
            } else {
                console.log(bot + " NO EXISTE")
            }
            zip.addLocalFolder(path.resolve(rutaAbsolutaKeyPath, "session-" + body.graba_session), "session-" + body.graba_session);
            let willSendthis = await new Promise((resolve, reject) => {
                zip.toBuffer((buffer) => {
                    console.log('Converting in-memory zip file to base64 encoded string');
                    resolve(buffer.toString('base64'));
                }, (err) => {
                    reject(err);
                });
            });
            if (!body.local) {
                var response_zip_ftp_ = await axios.post(process.env.URL_FTP_BUCKET, { "op": "ftp_archivo", "archivo_name": "session-" + body.graba_session + ".zip", "archivo_type": "application/zip", "archivo_base64": willSendthis }, { maxContentLength: Infinity, maxBodyLength: Infinity, headers: { "Content-Type": "application/json" } }).then((res) => {
                    return getStandardResponsePost(0, "OK", res.data);
                }).catch(err => {
                    return getStandardResponsePost(1, err, {});
                });
                //console.log(bot + "RESPUESTA ::" + JSON.stringify(response_zip_ftp_));
            } else {
                const rutaAbsolutaKey = path.resolve(rutaAbsolutaKeyPath, "session-" + body.graba_session);
                fs.writeFile(rutaAbsolutaKey + ".zip", willSendthis, 'base64', function (err) {
                    //console.log(err);
                });
                fs.rmSync(rutaAbsolutaKey, { recursive: true, force: true });
            }
            /*
            let Key = process.env.PATH_BUCKET+"session-" + body.graba_session + ".zip";
            const Bucket = process.env.S3_BUCKET;
            let requestBUCKET = {
                Bucket,
                Key,
                Body: bufferPDF
            };
            console.log(bot + "SE GRABA SESSION 3"+outputFile);
            let s3bucket = new AWS.S3();
            await s3bucket.putObject(requestBUCKET, async function (errarchivo, dataarchivo) {
                if (!errarchivo) {
                console.log("pdf save in S3!\n", { dataarchivo });
                } else {
                console.log("error in generate pdf!\n", errarchivo);
                }
            }).promise();
            */
        }

    },
    async iniciar_conversacion(client, body, url_notificacion, bot, configuracion_conversacion, intervalo_mensaje) {
        let data_1 = body.data_1;
        let data_2 = body.data_2;
        let data_3 = body.data_3;
        let data_4 = body.data_4;
        let data_5 = body.data_5;
        let data_6 = body.data_6;
        let data_7 = body.data_7;
        let data_8 = body.data_8;
        let data_9 = body.data_9;
        let data_10 = body.data_10;
        let conversaciones = [];
        var evento_error = {};
        var mensajes_notificacion = {};
        let numeros_blacklist = [];
        var datosUrl = [];
        var intervalo_blacklist = 0;
        // en caso de poner temporarizador 
        if (body.intervalo_blacklist) {
            intervalo_blacklist = body.intervalo_blacklist;
        }
        if (body.historial_conversacion) {
            conversaciones = body.historial_conversacion;
        }
        for (let i = 0; i < configuracion_conversacion.length; i++) {
            for (let j = 0; j < configuracion_conversacion[i].salida.length; j++) {
                if (configuracion_conversacion[i].salida[j].type === "url") {
                    var nombre_archivo = (configuracion_conversacion[i].salida[j].mensaje).substring((configuracion_conversacion[i].salida[j].mensaje).lastIndexOf("/") + "/".length, (configuracion_conversacion[i].salida[j].mensaje).length);
                    var response_axios = await axios.get(configuracion_conversacion[i].salida[j].mensaje, {
                        responseType: 'arraybuffer'
                    }).then((res) => {
                        var mimetype = res.headers['content-type'];
                        if (mimetype.includes(";")) {
                            mimetype = mimetype.split(";")[0];
                        }
                        const buffer = Buffer.from(res.data, 'binary').toString('base64');
                        return getStandardResponsePost(0, "OK", { base: buffer, type: mimetype });
                    }).catch(err => {
                        return getStandardResponsePost(1, err, {});
                    });
                    if (response_axios.status == "0") {
                        configuracion_conversacion[i].salida[j].nombrearchivo = nombre_archivo;
                        configuracion_conversacion[i].salida[j].base = response_axios.data.base;
                        configuracion_conversacion[i].salida[j].mimetype = response_axios.data.type;
                    }
                }
            }
        }

        console.log(bot + " CONVERSACIONES " + configuracion_conversacion.length);
        evento_error = configuracion_conversacion.find((item) => item.evento === "Error");
        evento_start = configuracion_conversacion.find((item) => item.evento === "Start");
        await new Promise((resolve, reject) => {
            client.on('message', async msg => {
                try {
                    console.log(bot + " INGRESO MENSAJE MESSAGE "+msg.from);
                    //console.log(bot+" "+JSON.stringify(msg));
                    if (msg.from.includes("@g.us") && !body.error_en_grupos) {
                        throw "CONVERSACION GRUPO";
                    }
                    if (intervalo_blacklist > 0 && numeros_blacklist.length > 0) {
                        let numeros_blacklist_tmp_in = numeros_blacklist.filter(item => item.numero === msg.from);
                        if (numeros_blacklist_tmp_in !== undefined && numeros_blacklist_tmp_in.length > 0) {
                            //console.log(numeros_blacklist_tmp_in[0].fecha);
                            //console.log(new Date() - numeros_blacklist_tmp_in[0].fecha);
                            //console.log((new Date() - numeros_blacklist_tmp_in[0].fecha) / (1000));
                            if ((new Date() - numeros_blacklist_tmp_in[0].fecha) / (1000) > intervalo_blacklist) {
                                console.log("SE CONVERSA");
                                var numeros_blacklist_tmp_out = numeros_blacklist.filter(item => item.numero !== msg.from);
                                if (numeros_blacklist_tmp_out === undefined || numeros_blacklist_tmp_out.length == 0) {
                                    numeros_blacklist = [];
                                } else {
                                    numeros_blacklist = numeros_blacklist_tmp_out;
                                }
                            } else {
                                console.log("NO SE  CONVERSA");
                                throw "BLACK LIST";
                            }
                        }
                    }
                    var mensaje_recibido = "";
                    var documento_recibido = {};
                    var terminar_do = false;
                    if (msg.type !== undefined && (msg.type == "document" || msg.type == "image")) {
                        //console.log(bot + " IMAGEN::::: " + JSON.stringify(msg));
                        if (msg._data !== undefined && msg._data.interactiveAnnotations !== undefined) {
                            documento_recibido.adicional = msg._data.interactiveAnnotations;
                        }
                        var media_document = await msg.downloadMedia();
                        documento_recibido.mimetype = media_document.mimetype;
                        documento_recibido.filename = media_document.filename;
                        documento_recibido.data = media_document.data;
                        mensaje_recibido = "documento_send"
                    } else if (msg.type !== undefined && msg.type == "location") {
                        //console.log(bot + " UBICACION ::::: " + JSON.stringify(msg));
                        documento_recibido.latitud = msg.location.latitude;
                        documento_recibido.longitud = msg.location.longitude;
                        mensaje_recibido = "ubicacion_send"
                    } else {
                        mensaje_recibido = msg.body;
                    }
                    // LLEGO MENSAJES TEMPORIZADOR
                    await new Promise(resolve => setTimeout(resolve, intervalo_mensaje));
                    do {
                        terminar_do = false;
                        var evento = "";
                        //var evento = configuracion_conversacion.find((item) => item.entrada.split(";").includes(mensaje_recibido));
                        for (let ig = 0; ig < configuracion_conversacion.length; ig++) {
                            if (configuracion_conversacion[ig].entrada != undefined && configuracion_conversacion[ig].entrada.length > 0) {
                                var entradass = configuracion_conversacion[ig].entrada.split(";");
                                for (let igg = 0; igg < entradass.length; igg++) {
                                    if (mensaje_recibido && mensaje_recibido.toUpperCase() == entradass[igg].toUpperCase()) {
                                        evento = configuracion_conversacion[ig];
                                        break;
                                    }
                                    if (mensaje_recibido && entradass[igg].includes("@@") && mensaje_recibido.toUpperCase().includes((entradass[igg].replace("@@", "")).toUpperCase())) {
                                        evento = configuracion_conversacion[ig];
                                        break;
                                    }
                                }
                            }
                        }
                        console.log(bot + " EVENTO EN BASE AL MSJ" + evento.length);
                        console.log(bot + " EVENTO EN BASE AL MSJ RESULTADO" + evento);

                        // CASO EL EVENTO NO EXISTA SE BUSCAR EL RETORNANR en base al ultimo registro.
                        if (evento.length == 0 || evento==undefined) {
                            console.log(bot + " INGRESO NO INICIAR EVENTO ");
                            evento = evento_error;
                            for (let il = conversaciones.length - 1; il >= 0; il--) {
                                if (conversaciones[il].numero === msg.from) {
                                    if (conversaciones[il].evento == "ListaPedido") { // NO FROMA PARTE DEL CALCULO
                                        continue;
                                    }
                                    // console.log( " SE INICIA FOR CONVERSACION "+ JSON.stringify(conversaciones[il]));
                                    console.log(bot + " SE INICIA FOR CONVERSACION ");
                                    var evento_retornar = configuracion_conversacion.find((item) => conversaciones[il].retornar != "" && item.evento === conversaciones[il].retornar);
                                    if (evento_retornar !== undefined) {
                                        evento = evento_retornar;
                                    } else {
                                        // CASO SEAN MENU OPCIONES
                                        var evento_retorna_arreglo_menu = conversaciones[il].retornar.split(";");
                                        //  console.log( " SE BUSCAR MENU EVENTOS SIN MENU RETORNO"+ evento_retorna_arreglo_menu);
                                        if (evento_retorna_arreglo_menu.length > 1) {
                                            for (let jl = 0; jl < evento_retorna_arreglo_menu.length; jl++) {
                                                var evento_msj = evento_retorna_arreglo_menu[jl].split(",");
                                                if ((evento_msj[1].toUpperCase() + "") === ("" + mensaje_recibido.toUpperCase())) {
                                                    var evento_retornar_menu = configuracion_conversacion.find((item) => item.evento === evento_msj[0]);
                                                    if (evento_retornar_menu !== undefined) {
                                                        evento = evento_retornar_menu;
                                                        break;
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    break;
                                }
                            }
                        }
                        if (evento.evento == "Error" && evento_start && evento_start.entrada.includes("%%%")) {
                            // CONVERSACION NUMERO CELULAR
                            let historico_conversacion = conversaciones.filter(item => item.numero === msg.from);
                            //console.log("HISTORICO :::" + JSON.stringify(historico_conversacion));
                            if (historico_conversacion.length == 0) {
                                evento = evento_start;
                            }
                            if (historico_conversacion.length == 1 && (""+historico_conversacion[0].evento).includes("Close")) {
                                evento = evento_start;
                            }
                        }
                        // SE AGREGA EL EVENTO  A LA CONVESACION
                        var conversacion_ingresado = { numero: msg.from, mensaje: mensaje_recibido, evento: evento.evento, retornar: evento.retornar, documento: documento_recibido };
                        conversaciones.push(conversacion_ingresado);
 //                       console.log("OBTENIDO EVENTO FINAL :" + evento.evento);
                         //console.log("OBTENIDO EVENTO FINALLLLLLL :" + JSON.stringify(evento));
                        var flagclean = "0";

                        for (let il = 0; il < evento.salida.length; il++) {

                            var mensaje_end = "";
                            // PEDIDOD
                            if (evento.salida[il].type !== "details" && il === 0) { // SOLO ENVIAMOS AL SERVER POSICION 0 END
                                if (evento.evento === "EndSolicitarPedido" || evento.evento === "EndRequestOrder") {
                                    // se invoca a AXIOS
                                    let result_details = conversaciones.filter(item => item.numero === msg.from);
                                    var param_evento_end = { "op": "notificar", "numero": msg.from, "pedido": result_details };
                                    var response_end = await axios.post(url_notificacion, param_evento_end).then((res) => {
                                        return getStandardResponsePost(0, "OK", res.data);
                                    }).catch(err => {
                                        return getStandardResponsePost(1, err, {});
                                    });
                                    mensaje_end = response_end.data.codigoventa;
                                } else if (evento.evento === "EndConsultaPedido" || evento.evento === "EndQueryOrder") {
                                    var param_evento_end = { "op": "buscar", "codigo": mensaje_recibido, "evento": evento.evento };
                                    var response_end = await axios.post(url_notificacion, param_evento_end).then((res) => {
                                        return getStandardResponsePost(0, "OK", res.data);
                                    }).catch(err => {
                                        return getStandardResponsePost(1, err, {});
                                    });
                                    // console.log(JSON.stringify(response_end));
                                    mensaje_end = response_end.data.message;
                                } else if (evento.evento.includes("End")) {
                                    // TAXXI 
                                    let result_details = conversaciones.filter(item => item.numero === msg.from);
                                    //console.log(JSON.stringify({ "op": "end_conversacion", "numero": msg.from, "conversacion": result_details }));
                                    var response_end = await axios.post(url_notificacion,
                                        { "op": "end_conversacion", "numero": msg.from, "conversacion": result_details }).then((res) => {
                                            return getStandardResponsePost(0, "OK", res.data);
                                        }).catch(err => {
                                            return getStandardResponsePost(1, err, {});
                                        });
                                    //console.log(JSON.stringify(response_end));
                                    mensaje_end = response_end.data.message;
                                    if (response_end.data.flagclean) {
                                        flagclean = response_end.data.flagclean;
                                    }
                                    // SE REENVIAN MENSAJES 2 mensjaes
                                    if (response_end.data.reenviar && response_end.data.numeroreenviar) {
                                        var numero_reenviar = (response_end.data.numeroreenviar + "").includes("@") ? response_end.data.numeroreenviar : response_end.data.numeroreenviar + "@c.us";
                                        await client.sendMessage(numero_reenviar, response_end.data.reenviar).then((r) => {
                                        }).catch(err => {
                                            console.log(" ENVIAR GRUPO ");
                                        });
                                    }
                                    if (response_end.data.reenviarubicacion_latitud && response_end.data.reenviarubicacion_longitud && response_end.data.numeroreenviar) {
                                        const loc = new Location(response_end.data.reenviarubicacion_latitud, response_end.data.reenviarubicacion_longitud, 'Ubicacion Envio');
                                        console.log("enviar ubicacion");
                                        //console.log(loc);
                                        await client.sendMessage(response_end.data.numeroreenviar, loc).then((r) => {
                                            //console.log("enviar" + r);
                                        }).catch(err => {
                                            //console.log(" ENVIAR GRUPO UBICACION" + err);
                                        });
                                    }
                                }
                            }
                            //TAXI
                            console.log(evento.salida[il]);
                            var listado = [];
                            if (evento.salida[il].type === "mensaje") {
                                // CASOS DONDE SE DESEE ENVIAR IMAGEN COMODIN IMAGEN
                                var imagen_url = "";
                                if (mensaje_end.includes("*IMAGES*")) {
                                    imagen_url = mensaje_end.split(";")[2];
                                    mensaje_end = mensaje_end.split(";")[0];
                                }

                                await client.sendMessage(msg.from, mensaje_end + evento.salida[il].mensaje).then((r) => {
                                }).catch(err => {
                                    //console.log("ERROR MENSAJE_TEXTO " + err);
                                });

                                if (imagen_url !== "") {
                                    var nombre_archivo = imagen_url.substring(imagen_url.lastIndexOf("/") + "/".length, imagen_url.length);
                                    var response_axios = await axios.get(imagen_url, {
                                        responseType: 'arraybuffer'
                                    }).then((res) => {
                                        var mimetype = res.headers['content-type'];
                                        if (mimetype.includes(";")) {
                                            mimetype = mimetype.split(";")[0];
                                        }
                                        const buffer = Buffer.from(res.data, 'binary').toString('base64');
                                        return getStandardResponsePost(0, "OK", { base: buffer, type: mimetype });
                                    }).catch(err => {
                                        return getStandardResponsePost(1, err, {});
                                    });
                                    if (response_axios.status == "0") {
                                        var media = new MessageMedia(
                                            response_axios.data.type,
                                            response_axios.data.base, nombre_archivo
                                        );
                                        await client.sendMessage(msg.from, media).then((r) => {
                                            console.log(" SEND MENSAJE");
                                        }).catch(err => {
                                            console.log(" ERROR MENSAJE ");
                                        });
                                    }

                                }

                            } else if (evento.salida[il].type === "details") {
                                var mensaje_details = evento.salida[il].mensaje + "\n";
                                var detalle_subproducto = new Array("", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "");// SE INCIALIZA EN VACIO
                                for (let ill = 0; ill < evento.salida[il].lista.length; ill++) {
                                    let result_details = conversaciones.filter(item => item.numero === msg.from && item.evento === evento.salida[il].lista[ill].evento);
                                    for (let ilm = 0; ilm < result_details.length; ilm++) {
                                        detalle_subproducto[ilm] = detalle_subproducto[ilm] + result_details[ilm].mensaje + "" + evento.salida[il].lista[ill].submensaje + " ";
                                    }
                                }
                                for (let ill = 0; ill < detalle_subproducto.length; ill++) {
                                    if (detalle_subproducto[ill] === "") {
                                        break;
                                    }
                                    mensaje_details += detalle_subproducto[ill].replace('\n', ' ') + "\n";
                                }
                                // SOLO PARA CASOS DONDE EXISTE UN DETALLE DE PEDIDOS SUBCALCULADOS
                                conversaciones.push({ numero: msg.from, mensaje: mensaje_details, evento: "ListaPedido", retornar: "", documento: documento_recibido });
                                await client.sendMessage(msg.from, mensaje_details).then((r) => {
                                    //                      console.log(bot+"SEND EVENTO",r);
                                }).catch(err => {
                                    console.log(" ERROR EVENTO ");
                                });
                            } else if (evento.salida[il].type === "lista") {
                                let sections = [{ title: evento.salida[il].mensaje, rows: [] }];
                                if (evento.salida[il].lista.length > 0) {
                                    listado = evento.salida[il].lista;
                                } else if (evento.salida[il].data === "data_1") {
                                    listado = data_1;
                                } else if (evento.salida[il].data === "data_2") {
                                    listado = data_2;
                                } else if (evento.salida[il].data === "data_3") {
                                    listado = data_3;
                                } else if (evento.salida[il].data === "data_4") {
                                    listado = data_4;
                                }
                                for (let ill = 0; ill < listado.length; ill++) {
                                    sections[0].rows.push({ title: listado[ill].mensaje, description: listado[ill].submensaje });
                                }
                                let list = new List(mensaje_end + evento.salida[il].mensaje, evento.salida[il].submensaje, sections, null, null);
                                await client.sendMessage(msg.from, list).then((r) => {
                                    //console.log(bot + "SEND MENSAJEE LISTA", r);
                                }).catch(err => {
                                    console.log(" ERROR MENSAJE ");
                                });
                            } else if (evento.salida[il].type === "lista_texto") {

                                if (evento.salida[il].lista.length > 0) {
                                    listado = evento.salida[il].lista;
                                } else if (evento.salida[il].data === "data_1") {
                                    listado = data_1;
                                } else if (evento.salida[il].data === "data_2") {
                                    listado = data_2;
                                } else if (evento.salida[il].data === "data_3") {
                                    listado = data_3;
                                } else if (evento.salida[il].data === "data_4") {
                                    listado = data_4;
                                } else if (evento.salida[il].data === "data_5") {
                                    listado = data_5;
                                } else if (evento.salida[il].data === "data_6") {
                                    listado = data_6;
                                } else if (evento.salida[il].data === "data_7") {
                                    listado = data_7;
                                } else if (evento.salida[il].data === "data_8") {
                                    listado = data_8;
                                } else if (evento.salida[il].data === "data_9") {
                                    listado = data_9;
                                } else if (evento.salida[il].data === "data_10") {
                                    listado = data_10;
                                }
                                // PARA CASOS EN LOS CUALES EXISTA SUB DATA o DEPENDENCIA
                                if(evento.salida[il].sub_data){
                                    try {
                                        let conversacion_tem = conversaciones.find(item => item.numero === msg.from && item.evento==evento.salida[il].sub_data);
                                        //console.log("TEMPORAL:::"+JSON.stringify(conversacion_tem));
                                        listado_sub  = listado.find(item => (item.codigo+"")===conversacion_tem.mensaje);
                                        //console.log("TEMPORAL11:::"+JSON.stringify(listado_sub));
                                        listado = listado_sub.sub_data;    
                                        //console.log("TEMPORAL11:::"+JSON.stringify(listado));
                                    } catch (errorparse) {
                                        
                                    }
                                    
                                }    
                                var mensajelista = "\n";
                                for (let ill = 0; ill < listado.length; ill++) {
                                    mensajelista = mensajelista + listado[ill].mensaje + "\n";
                                }
                                await client.sendMessage(msg.from, mensaje_end + evento.salida[il].mensaje + mensajelista).then((r) => {
                                    //console.log(bot + "SEND MENSAJEE LISTA TEXTO", r);
                                }).catch(err => {
                                    console.log(" ERROR EVENTO ");
                                });

                            } else if (evento.salida[il].type === "boton") {
                                var evento_boton = [];
                                if (evento.salida[il].lista.length > 0) {
                                    listado = evento.salida[il].lista;
                                } else if (evento.salida[il].data === "data_1") {
                                    listado = data_1;
                                } else if (evento.salida[il].data === "data_2") {
                                    listado = data_2;
                                } else if (evento.salida[il].data === "data_3") {
                                    listado = data_3;
                                } else if (evento.salida[il].data === "data_4") {
                                    listado = data_4;
                                }
                                for (let ill = 0; ill < listado.length; ill++) {
                                    evento_boton.push({ body: listado[ill].mensaje });
                                }
                                let button = new Buttons(mensaje_end + evento.salida[il].mensaje, evento_boton, null, null);
                                await client.sendMessage(msg.from, button).then((r) => {
                                    console.log(" SEND MENSAJEE");
                                }).catch(err => {
                                    console.log(" ERROR MENSAJE ");
                                });
                            } else if (evento.salida[il].type === "url") {
                                var media = new MessageMedia(
                                    evento.salida[il].mimetype,
                                    evento.salida[il].base, evento.salida[il].nombrearchivo
                                );
                                await client.sendMessage(msg.from, media).then((r) => {
                                    console.log(" SEND MENSAJE");
                                }).catch(err => {
                                    console.log(" ERROR MENSAJE ");
                                });
                            } else if (evento.salida[il].type === "api_find") {
                                var response_end = await axios.post(url_notificacion, { "op": "find_word", "numero": msg.from, "mensaje": evento.salida[il].mensaje }).then((res) => {
                                    return getStandardResponsePost(0, "OK", res.data);
                                }).catch(err => {
                                    return getStandardResponsePost(1, err, {});
                                });
                                //console.log(bot + "API FIND:::" + response_end);
                                var mensaje_api = mensaje_end + evento.salida[il].mensaje;
                                if (response_end.status == "0" && response_end.data.status == "0") {
                                    mensaje_api = response_end.data.message;
                                    //var conversacion_ingresado_find ={numero:msg.from,mensaje:response_end.data.conversacion.mensaje,evento:response_end.data.conversacion.evento,retornar:response_end.data.conversacion.retornar,documento:documento_recibido};
                                    //conversaciones.push(conversacion_ingresado_find);
                                    mensaje_recibido = response_end.data.conversacion.mensaje;
                                    terminar_do = true;
                                }
                                await client.sendMessage(msg.from, mensaje_api).then((r) => {
                                }).catch(err => {
                                    console.log(" ERROR EVENTO ");
                                });
                            } else if (evento.salida[il].type === "api_conversacion") {
                                let result_details = conversaciones.filter(item => item.numero === msg.from);
                                var numero_enviar_=msg.from;
                                if (msg.from.includes("@g.us")) {
                                    numero_enviar_=msg.author;
                                }
                                //console.log(bot + " API SEND REQUEST :::" + JSON.stringify({ "op": "find_conversacion", "numero": numero_enviar_, "mensaje": result_details, "salida": evento.salida[il] }));
                                var response_end = await axios.post(url_notificacion, { "op": "find_conversacion", "numero": numero_enviar_, "mensaje": result_details, "salida": evento.salida[il] }).then((res) => {
                                    return getStandardResponsePost(0, "OK", res.data);
                                }).catch(err => {
                                    return getStandardResponsePost(1, err, {});
                                });
                                //console.log(bot + "API CONVERSACION:::" + JSON.stringify(response_end));
                                var mensaje_api = mensaje_end + evento.salida[il].mensaje;
                                var msjenviar = "SI";
                                if (response_end.status == "0" && response_end.data.status == "0") {
                                    mensaje_api = response_end.data.message;
                                    mensaje_recibido = response_end.data.conversacion.mensaje;
                                    if (response_end.data.data_1) {
                                        data_1 = response_end.data.data_1;
                                    }
                                    if (response_end.data.data_2) {
                                        data_2 = response_end.data.data_2;
                                    }
                                    if (response_end.data.data_3) {
                                        data_3 = response_end.data.data_3;
                                    }
                                    if (response_end.data.data_4) {
                                        data_4 = response_end.data.data_4;
                                    }
                                    if (response_end.data.data_5) {
                                        data_5 = response_end.data.data_5;
                                    }
                                    if (response_end.data.data_6) {
                                        data_6 = response_end.data.data_6;
                                    }
                                    if (response_end.data.data_6) {
                                        data_6 = response_end.data.data_6;
                                    }
                                    if (response_end.data.data_7) {
                                        data_6 = response_end.data.data_7;
                                    }
                                    if (response_end.data.data_8) {
                                        data_6 = response_end.data.data_8;
                                    }

                                    if (mensaje_recibido == "@close@") {
                                        mensaje_api = response_end.data.message + mensaje_end + evento.salida[il].mensaje;
                                        flagclean = "1";
                                        conversacion_ingresado.evento = response_end.data.conversacion.evento;
                                        if (intervalo_blacklist > 0) {
                                            numeros_blacklist.push({ "numero": msg.from, "fecha": new Date() });
                                        }
                                    } else if (mensaje_recibido == "@end@") {
                                        mensaje_api = response_end.data.message + "\n" + (mensaje_end!=undefined && mensaje_end?mensaje_end:"") + evento.salida[il].mensaje;
                                        flagclean = "1";
                                    } else if (mensaje_recibido == "@find_conversacion@") {
                                        mensaje_api = response_end.data.message;
                                        terminar_do = true;
                                        if(response_end.data.msjenviar){
                                            msjenviar = response_end.data.msjenviar; 
                                        } 
                                        if(response_end.data.flagclean){
                                            flagclean = response_end.data.flagclean; 
                                        }
                                        //console.log("API terminar_do"+response_end.data.terminar_do);
                                        if(response_end.data.terminar_do){
                                            terminar_do =false; 
                                            console.log("API INGRESO");
                                        } 
                                        conversaciones.push({ numero: msg.from, mensaje: response_end.data.conversacion.mensaje, evento: response_end.data.conversacion.evento, retornar: response_end.data.conversacion.retornar, documento: documento_recibido,datos_temporal:response_end.data.datos_temporal});
                                     } else if (mensaje_recibido == "@lst@") {
                                        terminar_do = true;
                                        msjenviar = "NO"; 
                                        conversaciones.push({ numero: msg.from, mensaje: mensaje_end + evento.salida[il].mensaje, evento: response_end.data.conversacion.evento, retornar: response_end.data.conversacion.retornar, documento: documento_recibido,datos_temporal:response_end.data.datos_temporal });
                                    } else {
                                        mensaje_api = response_end.data.message + mensaje_end + evento.salida[il].mensaje;
                                        terminar_do = true;
                                        conversaciones.push({ numero: msg.from, mensaje: response_end.data.conversacion.mensaje, evento: response_end.data.conversacion.evento, retornar: response_end.data.conversacion.retornar, documento: documento_recibido,datos_temporal:response_end.data.datos_temporal});
                                        //console.log("CONNNNN :::: " + JSON.stringify(conversaciones));
                                    }
                                }
                                // SE REENVIA A UN NUMERO EN CASO EXISTA.
                                if (response_end.data.reenviar && response_end.data.numeroreenviar) {
                                    var numero_reenviar = (response_end.data.numeroreenviar + "").includes("@") ? response_end.data.numeroreenviar : response_end.data.numeroreenviar + "@c.us";
                                    await client.sendMessage(numero_reenviar, response_end.data.reenviar).then((r) => {
                                    }).catch(err => {
                                        //console.log(" REENVIAR MENSAJE ");
                                    });
                                }
                                if (response_end.data.reenviar_2 && response_end.data.numeroreenviar_2) {
                                    var numero_reenviar = (response_end.data.numeroreenviar_2 + "").includes("@") ? response_end.data.numeroreenviar_2 : response_end.data.numeroreenviar_2 + "@c.us";
                                    await client.sendMessage(numero_reenviar, response_end.data.reenviar_2).then((r) => {
                                    }).catch(err => {
                                        //console.log(" REENVIAR MENSAJE  2");
                                    });
                                }

                                if (msjenviar == "SI") {
                                    var imagen_url = "";
                                    if (mensaje_api.includes("*IMAGES*")) {
                                        imagen_url = mensaje_api.split(";")[2];
                                        mensaje_api = mensaje_api.split(";")[0];
                                    }
                                    if (mensaje_api) {
                                        // EN CASO DE MENSAJES DE ERROR SE REEMPLAZA TODO EL TEXTO
                                        if (response_end.data.message_error) {
                                            mensaje_api = response_end.data.message_error;
                                        }
                                        await client.sendMessage(msg.from, mensaje_api).then((r) => {
                                        }).catch(err => {
                                            //console.log(" ERROR EVENTO ");
                                        });
                                    }
                                    if (imagen_url !== "") {
                                        var nombre_archivo = imagen_url.substring(imagen_url.lastIndexOf("/") + "/".length, imagen_url.length);
                                        var response_axios = await axios.get(imagen_url, {
                                            responseType: 'arraybuffer'
                                        }).then((res) => {
                                            var mimetype = res.headers['content-type'];
                                            if (mimetype.includes(";")) {
                                                mimetype = mimetype.split(";")[0];
                                            }
                                            const buffer = Buffer.from(res.data, 'binary').toString('base64');
                                            return getStandardResponsePost(0, "OK", { base: buffer, type: mimetype });
                                        }).catch(err => {
                                            return getStandardResponsePost(1, err, {});
                                        });
                                        if (response_axios.status == "0") {
                                            var media = new MessageMedia(
                                                response_axios.data.type,
                                                response_axios.data.base, nombre_archivo
                                            );
                                            await client.sendMessage(msg.from, media).then((r) => {
                                                console.log(" SEND MENSAJE");
                                            }).catch(err => {
                                                console.log(" ERROR MENSAJE ");
                                            });
                                        }

                                    }

                                }
                            }

                        }
                        // SE PONER LOS MENSJAES
                        console.log(bot + " EVENTO COMPLETO " + JSON.stringify(evento));
                        if (evento.evento === "Start" || flagclean === "1" || evento.retornar === "Start") {
                            var result_numero = conversaciones.filter(item => item.numero !== msg.from);
                            console.log(" CLEAN REGISTROS :  " + result_numero.length + "----" + JSON.stringify(result_numero))
                            if (result_numero === undefined || result_numero.length == 0) {
                                conversaciones = [];
                            } else {
                                conversaciones = result_numero;
                            }
                            // siempre dejamos el ultimo registro OJO SIN DOCUMENTO
                            conversacion_ingresado.documento = {};
                            conversaciones.push(conversacion_ingresado);
                            if (conversacion_ingresado.retornar == "Start") { // EN CASO EL ULTIMO RETORNO ES START SE AGREGA
                                terminar_do = true;
                            }
                        }
                        console.log(" conversaciones");
                        //console.log(" " + JSON.stringify(conversaciones));
                        if (mensaje_recibido === "fin") {
                            console.log(" SET  FINALIZAE");
                            resolve("OK");
                        }
                        console.log("terminar_do : "+terminar_do);
                    } while (terminar_do); // CUANDO ES TRUE SIGUE EN EL WHILE 

                } catch (err) {
                    console.log(' El error es : ' + err);
                }
            })
        })
    },    
    async iniciar_bot(client, body, url_notificacion, bot, configuracion_conversacion, intervalo_mensaje) {
        //console.log(bot + " CONVERSACIONES BOT " + configuracion_conversacion.length);
        await new Promise((resolve, reject) => {
            client.on('message', async msg => {
                try {
                    console.log(bot + " INGRESO MENSAJE MESSAGE "+msg.from);
                    //console.log(bot+" "+JSON.stringify(msg));
                    if (msg.from.includes("@g.us") && !(body.error_en_grupos && (body.error_en_grupos=="%" || body.error_en_grupos==msg.from))) {
                        throw "CONVERSACION GRUPO";
                    }
                    
                    var mensaje_recibido = "";
                    var documento_recibido = {};

                    if (msg.type !== undefined && (msg.type == "document" || msg.type == "image" || msg.type == "ptt" || msg.type == "audio" )) {
                        //console.log(bot + " IMAGEN::::: " + JSON.stringify(msg));
                        if (msg._data !== undefined && msg._data.interactiveAnnotations !== undefined) {
                            documento_recibido.adicional = msg._data.interactiveAnnotations;
                        }
                        var media_document = await msg.downloadMedia();
                        documento_recibido.mimetype = media_document.mimetype;
                        documento_recibido.filename = media_document.filename;
                        documento_recibido.data = media_document.data;
                        mensaje_recibido = "documento_send";
                    } else if (msg.type !== undefined && msg.type == "location") {
                        //console.log(bot + " UBICACION ::::: " + JSON.stringify(msg));
                        documento_recibido.latitud = msg.location.latitude;
                        documento_recibido.longitud = msg.location.longitude;
                        mensaje_recibido = "ubicacion_send"
                    } else {
                        mensaje_recibido = msg.body;
                    }
                    // LLEGO MENSAJES TEMPORIZADOR
                    await new Promise(resolve => setTimeout(resolve, intervalo_mensaje));
                    var numero_enviar_=msg.from;
                    var numero_enviar_grupo="";
                    if (msg.from.includes("@g.us")) {
                        numero_enviar_=msg.author;
                        numero_enviar_grupo=msg.from;
                    }
                    var conversacion_ingresado = { "op": "find_conversacion",token_qr:body.token_qr,numero: numero_enviar_, mensaje: mensaje_recibido,  documento: documento_recibido,numero_grupo:numero_enviar_grupo };
                    console.log(bot + " API SEND REQUEST :::" , JSON.stringify(conversacion_ingresado));
                    var response_end = await axios.post(url_notificacion, conversacion_ingresado).then((res) => {
                        return getStandardResponsePost(0, "OK", res.data);
                    }).catch(err => {
                        return getStandardResponsePost(1, err, {});
                    });
                    console.log(bot + "API SEND RESPONSE:::" , JSON.stringify(response_end));
                    if (response_end.status == "0" && response_end.data.status == "0") {
                        var arreglo_mensajes = [];
                        var numero_enviar =msg.from; 
                        if(response_end.data.numero){
                            numero_enviar = (response_end.data.numero+ "").includes("@") ? response_end.data.numero :response_end.data.numero + "@c.us";
                        }                        
                        if(response_end.data.tipo){
                            arreglo_mensajes.push({tipo:response_end.data.tipo,mensaje_salida:response_end.data.mensaje_salida});
                        }else if(response_end.data.mensajes) {
                            arreglo_mensajes=response_end.data.mensajes;
                        }       
                        if(arreglo_mensajes.length>0){

                            for (let ig1 = 0; ig1 < arreglo_mensajes.length; ig1++) {
                                var tipo = arreglo_mensajes[ig1].tipo;
                                if(tipo=="mensaje"){
                                    await client.sendMessage(numero_enviar, arreglo_mensajes[ig1].mensaje_salida).then((r) => {
                                    }).catch(err => {
                                        console.log(" ERROR EVENTO ");
                                    });
                                }else if(tipo=="imagenbase64"){
                                    const media = new MessageMedia(
                                        'image/png',
                                        arreglo_mensajes[ig1].mensaje_salida
                                    );
                                    await client.sendMessage(numero_enviar, media).then((r) => {
                                        console.log(bot + "SEND MENSAJE");
                                    }).catch(err => {
                                        console.log(" ERROR EVENTO ");
                                    });
                                }else if(tipo=="url"){                                      
                                    var response_axios = await axios.get(arreglo_mensajes[ig1].mensaje_salida, {
                                        responseType: 'arraybuffer'
                                    }).then((res) => {
                                        var mimetype = res.headers['content-type'];
                                        if (mimetype.includes(";")) {
                                            mimetype = mimetype.split(";")[0];
                                        }
                                        const buffer = Buffer.from(res.data, 'binary').toString('base64');
                                        return getStandardResponsePost(0, "OK", { base: buffer, type: mimetype });
                                    }).catch(err => {
                                        return getStandardResponsePost(1, err, {});
                                    });
                                    if (response_axios.status == "0") {
                                        //console.log("response_axios");
                                        //console.log(response_axios);
                                        const media = new MessageMedia(
                                            response_axios.data.type,
                                            response_axios.data.base, arreglo_mensajes[ig1].nombrearchivo
                                        );
                                        if((response_axios.data.type+"").includes("audio/mpeg")){ 
                                            console.log("ES AUDIO");        
                                            await client.sendMessage(numero_enviar, media,{sendAudioAsVoice: true}).then((r) => {
                                                console.log(bot + "SEND MENSAJE");
                                            }).catch(err => {
                                                console.log(" ERROR EVENTO ");
                                            });  
                                        }else{
                                            await client.sendMessage(numero_enviar, media).then((r) => {
                                                console.log(bot + "SEND MENSAJE");
                                            }).catch(err => {
                                                console.log(" ERROR EVENTO ");
                                            });                                                 
                                        }
                                    }
                                }  
                                await new Promise(resolve => setTimeout(resolve, 1000));
                            }
                        }
                        // SE REENVIAN MENSAJES 2 mensjaes
                        if (response_end.data.reenviar && response_end.data.numeroreenviar) {
                            var numero_reenviar = (response_end.data.numeroreenviar + "").includes("@") ? response_end.data.numeroreenviar : response_end.data.numeroreenviar + "@c.us";
                            await client.sendMessage(numero_reenviar, response_end.data.reenviar).then((r) => {
                            }).catch(err => {
                                console.log(" ENVIAR GRUPO ");
                            });
                        }
                        if (response_end.data.reenviar_2 && response_end.data.numeroreenviar_2) {
                            var numero_reenviar = (response_end.data.numeroreenviar_2 + "").includes("@") ? response_end.data.numeroreenviar_2 : response_end.data.numeroreenviar_2 + "@c.us";
                            await client.sendMessage(numero_reenviar, response_end.data.reenviar_2).then((r) => {
                            }).catch(err => {
                                console.log(" ENVIAR GRUPO ");
                            });
                        }
                        
                    }
                } catch (err) {
                    console.log(' El error es : ' + err);
                }
            })
        })
    },
    async inicializar(browserP, body, rutaAbsolutaKeyPath, url_notificacion, bot) {
        let client=null;
        var carpeta_limpiar="";
        try { 
            console.log("PAYLOAD",JSON.stringify(body));
            var evento_timeout = null;
            var browserWSEndpointP = "";
            if(body.autobrowserlinux || body.autobrowserwindows){
               browserWSEndpointP = await (await browserP).wsEndpoint();
            }  
            console.log("browserWSEndpointP"+browserWSEndpointP);
            if (body.carga_session) {
                console.log("carga_session"+body.carga_session);
                var nombre_archivo_key = (body.carga_session).substring((body.carga_session).lastIndexOf("/") + "/".length, (body.carga_session).length);
                console.log(nombre_archivo_key.replace("session-", "").replace(".zip", ""));
                const rutaAbsolutaKey = path.resolve(rutaAbsolutaKeyPath, nombre_archivo_key);
                if(!body.local){
                    const response_axios_c = await axios.get(body.carga_session, {
                        responseType: 'stream',
                    });
                    await pipeline(response_axios_c.data, fs.createWriteStream(rutaAbsolutaKey));
                }
                console.log(rutaAbsolutaKey);
                if(!fs.existsSync(rutaAbsolutaKey)) {
                    throw err;
                }
                await fs.createReadStream(rutaAbsolutaKey)
                    .pipe(unzipper.Extract({ path: rutaAbsolutaKeyPath }))
                    .on('entry', entry => entry.autodrain())
                    .promise()
                    .then(() => console.log('done'), e => console.log('error done', e));
                client = new Client({ webVersionCache:{type: 'none'},  puppeteer: (body.autobrowserlinux || body.autobrowserwindows?{ browserWSEndpoint: browserWSEndpointP }:"") ,authStrategy: new LocalAuth({ clientId: nombre_archivo_key.replace("session-", "").replace(".zip", ""), dataPath: rutaAbsolutaKeyPath, puppeteer: (body.autobrowserlinux || body.autobrowserwindows?{ browserWSEndpoint: browserWSEndpointP }:"") }) });                
                body.load_session = nombre_archivo_key.replace("session-", "").replace(".zip", "");
                carpeta_limpiar = path.resolve(rutaAbsolutaKeyPath, "session-"+nombre_archivo_key.replace("session-", "").replace(".zip", ""));
            } else if (body.load_session) {
                console.log("load_session"+body.load_session);
                client = new Client({ webVersionCache:{type: 'none'},puppeteer: (body.autobrowserlinux || body.autobrowserwindows?{ browserWSEndpoint: browserWSEndpointP }:""), authStrategy: new LocalAuth({ clientId: body.load_session, dataPath: rutaAbsolutaKeyPath, puppeteer: (body.autobrowserlinux || body.autobrowserwindows?{ browserWSEndpoint: browserWSEndpointP }:"") }) });
                console.log(rutaAbsolutaKeyPath);
            } else if (body.graba_session) {
                console.log("graba_session::"+body.graba_session);
                client = new Client({ webVersionCache:{type: 'none'},puppeteer: (body.autobrowserlinux || body.autobrowserwindows?{ browserWSEndpoint: browserWSEndpointP }:""), authStrategy: new LocalAuth({ clientId: body.graba_session, dataPath: rutaAbsolutaKeyPath, puppeteer: (body.autobrowserlinux || body.autobrowserwindows?{ browserWSEndpoint: browserWSEndpointP }:"") }) });
                console.log(rutaAbsolutaKeyPath);
                carpeta_limpiar = path.resolve(rutaAbsolutaKeyPath, "session-"+body.graba_session);
            } else {
                console.log("else");
                client = new Client({ webVersionCache:{type: 'none'}, puppeteer: (body.autobrowserlinux || body.autobrowserwindows?{ browserWSEndpoint: browserWSEndpointP }:"") });
            }
            // SE INICIALIZA
            var contador = 0;
            var contador_temp = 0;

            var intentos_supera = false;
            if (body.carga_session || body.load_session) {
                const [resultInicializate, resultReady] = await Promise.all(
                    [
                        client.initialize(),
                        await new Promise((resolve, reject) => {
                            var evento = false;
                            console.log(bot + 'READY START BUSCAR');
                            evento_timeout = setInterval(() => {
                                console.log(bot + 'BUSCAR CONTADOR ' + contador + " EVENRO " + evento);
                                if (evento == false && contador > 60) {// MAXIMO 16 segundos
                                    console.log(bot + 'READY NO RECEIVED');
                                    if (url_notificacion) {
                                        var response_end = axios.post(url_notificacion, { "op": "qr", "qr": "SE_ESPERO_NO_SE_INICIAR_NUEVAMENTE", "session": body.load_session, "ID": body.ID }).then((res) => {
                                            return getStandardResponsePost(0, "OK", res.data);
                                        }).catch(err => {
                                            return getStandardResponsePost(1, err, {});
                                        });
                                        //console.log(response_end);
                                    }
                                    intentos_supera =true;
                                    resolve("OK");
                                    clearInterval(evento_timeout);
                                    client.destroy(); // SI NO SE ESCANEO NO SE PUEDE ELIMINAR
                                } else {
                                    contador = contador + 1;
                                }
                            }, 2000);
                            client.on('ready', () => {
                                evento = true;
                                console.log(bot + 'READY RECEIVED READY BUSCAR');
                                if (url_notificacion) {
                                    console.log(bot + 'READY RECEIVED READY BUSCAR111');
                                    console.log("request_end" + JSON.stringify({ "op": "qr", "qr": "CONECTADO BUSCAR", "numero": client.info.me.user, "session": body.load_session, "estado": "CONECTADO", "ID": body.ID }));
                                    var response_end = axios.post(url_notificacion, { "op": "qr", "qr": "CONECTADO BUSCAR", "numero": client.info.me.user, "session": body.load_session, "estado": "CONECTADO", "ID": body.ID }).then((res) => {
                                        return getStandardResponsePost(0, "OK", res.data);
                                    }).catch(err => {
                                        return getStandardResponsePost(1, err, {});
                                    });
                                    console.log("response_end" + response_end);

                                }
                                resolve("OK");
                            });
                        })
                    ]);
            } else {
                const [resultInicializate, resultQR, resultReady] = await Promise.all(
                    [
                        client.initialize(),
                        client.on('qr', (qr) => {
                            // Generate and scan this code with your phone
                            console.log(bot + 'QR RECEIVED', qr);
                            if (url_notificacion) {
                                var response_end = axios.post(url_notificacion, { "op": "qr", "qr": qr, "session": body.graba_session, "ID": body.ID }).then((res) => {
                                    return getStandardResponsePost(0, "OK", res.data);
                                }).catch(err => {
                                    return getStandardResponsePost(1, err, {});
                                });
                            }else{
                             // SE GENERA EN CONSOLA EL QR   
                             qrcode.generate(qr,{small:true});
                            }   
                            contador++;
                        }),
                        await new Promise((resolve, reject) => {
                            var evento = false;
                            console.log(bot + 'READY START');
                            client.on('ready', () => {
                                console.log(bot + 'READY RECEIVED');
                                evento = true;
                                if (url_notificacion) {
                                    //console.log(":::::"+JSON.stringify({ "op": "qr", "qr": "CONECTADO", "numero": client.info.me.user, "session": body.graba_session, "estado": "CONECTADO", "ID": body.ID }),url_notificacion);
                                    var response_end = axios.post(url_notificacion, { "op": "qr", "qr": "CONECTADO", "numero": client.info.me.user, "session": body.graba_session, "estado": "CONECTADO", "ID": body.ID }).then((res) => {
                                        return getStandardResponsePost(0, "OK", res.data);
                                    }).catch(err_ => {
                                        return getStandardResponsePost(1, err_, {});
                                    });
                                }
                                resolve("OK");
                            });
                            evento_timeout = setInterval(() => {
                                //console.log(bot + 'READY FIND : evento ' + evento + " contador QR= " + contador+" CONTADOR TRX = "+contador_temp);
                                if (evento == false && (contador > 3 || contador_temp>40)) {
                                    console.log(bot + 'READY NO RECEIVED');
                                    // NOTA VECES,INICIAR_NUEVAMENTE NO BORRAR
                                    if (url_notificacion) {
                                        var response_end = axios.post(url_notificacion, { "op": "qr", "qr": "SE_NOTIFICO_3_VECES,INICIAR_NUEVAMENTE", "session": body.graba_session, "ID": body.ID }).then((res) => {
                                            return getStandardResponsePost(0, "OK", res.data);
                                        }).catch(err => {
                                            return getStandardResponsePost(1, err, {});
                                        });
                                        //console.log(response_end);
                                    }
                                    intentos_supera =true;
                                    resolve("OK");
                                    clearInterval(evento_timeout);
                                    client.destroy(); // SI NO SE ESCANEO NO SE PUEDE ELIMINAR
                                }else{
                                    contador_temp=contador_temp+1;
                                }                                    
                            }, 5000);
                        })
                    ]);
            }
            if (evento_timeout != null) {
                console.log(bot + "ELIMINO");
                clearInterval(evento_timeout);
            }
            if(intentos_supera){
                // SE CIERRA TODO
                throw err;
            }   
            console.log("ENTRO AQUI IF");
        } catch (err) {
            console.log("ENTRO AQUI CATCH INICIO SESSION");
            client = null;
            if (browserP) {
                console.log(bot + "CLOSE BROWKSER CATCH")
                await (await browserP).close();
            }
            if (evento_timeout != null) {
                console.log(bot + "ELIMINO");
                clearInterval(evento_timeout);
            }
            // SE LIMPIA LA CARPETA
            if (carpeta_limpiar && fs.existsSync(carpeta_limpiar)) {
                console.log(bot + "SE LIMPIA LA CARPETA");
                fs.rmSync(carpeta_limpiar, { recursive: true, force: true });
            }
//            console.log( err)
        }
        return client;
    },
    async grupos(client, log, url_notificacion) {
        let bot = log;
        console.log(bot + 'Client esta en grupos');
        let chats = await client.getChats();
        //const groups = chats.filter(chat => chat.isGroup==true && chat.name!= undefined && chat.name.includes(body.grupo));
        console.log(JSON.stringify(chats));
        let grupos_finales = [];
        for (let ig1 = 0; ig1 < chats.length; ig1++) {
            if (chats[ig1].isGroup && chats[ig1].name != undefined) {
                grupos_finales.push({ "id_grupo": chats[ig1].id._serialized, "nombre_grupo": chats[ig1].name })
            }
        }
        //            const groups = chats.filter(chat => chat.isGroup==true && chat.name!= undefined);
        if (url_notificacion) {
            var response_end = await axios.post(url_notificacion, { "op": "grupos", "mensajes": grupos_finales }).then((res) => {
                return getStandardResponsePost(0, "OK", res.data);
            }).catch(err => {
                return getStandardResponsePost(1, err, {});
            });
            //console.log(bot + "" + JSON.stringify(response_end));
            //            return getStandardResponsePost(0, "Se busco el grupo", chats);// NO SE RETORNA
        }
        return getStandardResponsePost(0, "OK", grupos_finales);
    },
    async validar_whatsapp(client, validar_numero, log, intervalo_mensaje, url_notificacion, cantidad_a_notificar) {
        let bot = log;
        if (validar_numero != null && validar_numero.length > 0) {
            //console.log(bot + " VALIDAR NUMEROS " + validar_numero.length);
            var validar_numero_ = [];
            var session_closed=false;
            for (let i = 0; i < validar_numero.length; i++) {
                if(session_closed){
                    break;
                }    
                //console.log(bot + "INICIO MSJ :" + validar_numero[i].numero + " POSICION :" + validar_numero[i].posicion);
                var numero = (validar_numero[i].numero + "").includes("@") ? validar_numero[i].numero : validar_numero[i].numero + "@c.us";
                await client.getNumberId(numero).then((r) => {
                    if (r == null) {
                        validar_numero[i].estado = "NO";
                    } else {
                        validar_numero[i].estado = "SI";
                    }
                }).catch(err => {
                    validar_numero[i].estado = "ERROR";
                    //console.log(" ERROR EVENTO ");
                    if((err+"").includes("Session closed")){
                        session_closed=true;
                    }
                });
                validar_numero_.push({ "posicion": validar_numero[i].posicion, "estado": validar_numero[i].estado })
                if (url_notificacion) { // ES ASINCRONO               
                    if (i % cantidad_a_notificar == 0 || i + 1 == validar_numero.length) {
                        console.log(bot + "SE NOTIFICA " + i);
                        var response_end = await axios.post(url_notificacion, { "op": "save_validanumero", "validar_numero": validar_numero_ }).then((res) => {
                            return getStandardResponsePost(0, "OK", res.data);
                        }).catch(err => {
                            return getStandardResponsePost(1, err, {});
                        });
                        validar_numero_ = [];
                    }
                }
                await new Promise(resolve => setTimeout(resolve, intervalo_mensaje));
            }
            if(session_closed){
                return getStandardResponsePost(1, "No se puede inicializar la session enviada de whatsapp , genere un nuevo token",[] );
            }else{
                return getStandardResponsePost(0, "OK", validar_numero_);
            }    
        } else {
            console.log(bot + "NO EXISTEN VALIDACIONES A ENVIAR");
            return getStandardResponsePost(1, "NO EXISTEN VALIDACIONES A ENVIAR", {});
        }
    },
    async notificar(client, mensajes, log, intervalo_mensaje, url_notificacion, cantidad_a_notificar) {
        let bot = log || '::::: ';
        let validar_numero_ = [];
        let session_closed = false;
          let datosUrl = []; // <-- AÑADIR ESTO AQUÍ


        if (!mensajes || !Array.isArray(mensajes) || mensajes.length === 0) {
            console.log(bot + "NO EXISTEN MENSAJES A ENVIAR");
            return getStandardResponsePost(1, "NO EXISTEN MENSAJES A ENVIAR", {});
        }

        console.log(bot + "ENVIAR MENSAJES: " + mensajes.length);
        for (let i = 0; i < mensajes.length; i++) {
            if (session_closed) {
                break;
            }

            // Validar que el mensaje tenga un número
            if (!mensajes[i].numero || typeof mensajes[i].numero !== 'string') {
                console.log(bot + "NÚMERO INVÁLIDO EN MENSAJE: " + JSON.stringify(mensajes[i]));
                mensajes[i].estado = "Error: Número inválido";
                validar_numero_.push(mensajes[i]);
                continue;
            }

            // Separar números (si hay múltiples separados por ;)
            let numeros = mensajes[i].numero.split(";");
            for (let iq = 0; iq < numeros.length; iq++) {
                if (!numeros[iq] || numeros[iq].trim() === '') {
                    console.log(bot + "VACIO NUMERO EN POSICIÓN: " + iq);
                    mensajes[i].estado = "Error: Número vacío";
                    continue;
                }

                // Formatear número
                let numero = numeros[iq].includes("@") ? numeros[iq] : numeros[iq] + "@c.us";
                console.log(bot + "ENVIANDO A: " + numero);

                // Validar si el número está registrado en WhatsApp
                let isValidNumber = await client.getNumberId(numero);
                if (!isValidNumber) {
                    console.log(bot + "NÚMERO NO REGISTRADO: " + numero);
                    mensajes[i].estado = "Error: Número no registrado en WhatsApp";
                    validar_numero_.push(mensajes[i]);
                    continue;
                }

                // Enviar mensaje según el tipo
                try {
                    if (mensajes[i].mensaje) {
                        await client.sendMessage(numero, mensajes[i].mensaje);
                        console.log(bot + "SEND MENSAJE_1");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].pdfbase64) {
                        let pdf_nombre = mensajes[i].pdfnombre || "pdf.pdf";
                        const media = new MessageMedia('application/pdf', mensajes[i].pdfbase64, pdf_nombre);
                        await client.sendMessage(numero, media);
                        console.log(bot + "SEND MENSAJE PDF");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].xmlbase64) {
                        let xml_nombre = mensajes[i].xmlnombre || "xml.xml";
                        const media = new MessageMedia('application/xml', mensajes[i].xmlbase64, xml_nombre);
                        await client.sendMessage(numero, media);
                        console.log(bot + "SEND MENSAJE XML");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].imagenbase64) {
                        const media = new MessageMedia('image/png', mensajes[i].imagenbase64);
                        await client.sendMessage(numero, media);
                        console.log(bot + "SEND MENSAJE IMAGEN");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].stickerbase64) {
                        const media = new MessageMedia('image/webp', mensajes[i].stickerbase64);
                        await client.sendMessage(numero, media, { sendMediaAsSticker: true });
                        console.log(bot + "SEND MENSAJE STICKER");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].lista) {
                        let sections = [{ title: 'sectionTitle', rows: [{ title: 'ListItem1', description: 'desc' }, { title: 'ListItem2' }] }];
                        let list = new List('List body', 'btnText', sections, 'Title', 'footer');
                        await client.sendMessage(numero, list);
                        console.log(bot + "SEND MENSAJE LISTA");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].boton && mensajes[i].contenido.type === "boton") {
                        let evento_boton = mensajes[i].contenido.lista.map(item => ({ body: item.mensaje }));
                        let button = new Buttons(mensajes[i].contenido.mensaje, evento_boton, null, null);
                        await client.sendMessage(numero, button);
                        console.log(bot + "SEND BOTON");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].boton && mensajes[i].contenido.type === "lista") {
                        let sections = [{ title: mensajes[i].contenido.mensaje, rows: mensajes[i].contenido.lista.map(item => ({ title: item.mensaje, description: item.submensaje })) }];
                        let list = new List(mensajes[i].contenido.mensaje, mensajes[i].contenido.submensaje, sections, null, null);
                        await client.sendMessage(numero, list);
                        console.log(bot + "SEND MENSAJE LISTA");
                        mensajes[i].estado = "Enviado";
                    } else if (mensajes[i].url) {
                        let nombre_archivo = mensajes[i].url.substring(mensajes[i].url.lastIndexOf("/") + 1) || "archivo.png";
                        let response_axios = datosUrl.find(item => item.data.direccionurl === mensajes[i].url);
                        if (!response_axios) {
                            response_axios = await axios.get(mensajes[i].url, { responseType: 'arraybuffer' });
                            let mimetype = response_axios.headers['content-type'].split(";")[0];
                            let extension_mimetype = mimetype.includes("/") ? mimetype.split("/")[1] : mimetype;
                            if (!nombre_archivo.toUpperCase().match(/\.(MP3|MP4|TXT|PDF|PNG|JPG|GIF|XML)$/)) {
                                nombre_archivo = `archivo.${extension_mimetype}`;
                            }
                            const buffer = Buffer.from(response_axios.data, 'binary').toString('base64');
                            response_axios = getStandardResponsePost(0, "OK", { base: buffer, type: mimetype, nombrearchivo: nombre_archivo, direccionurl: mensajes[i].url });
                            datosUrl.push(response_axios);
                        }
                        if (response_axios.status === "0") {
                            const media = new MessageMedia(response_axios.data.type, response_axios.data.base, response_axios.data.nombrearchivo);
                            await client.sendMessage(numero, media);
                            console.log(bot + "SEND MENSAJE MEDIA");
                            mensajes[i].estado = "Enviado";
                        } else {
                            mensajes[i].estado = "Error: No se pudo descargar el archivo";
                            console.log(bot + "ERROR DESCARGA URL: " + JSON.stringify(response_axios));
                        }
                    } else {
                        mensajes[i].estado = "Error: Tipo de mensaje no soportado";
                        console.log(bot + "TIPO DE MENSAJE NO SOPORTADO: " + JSON.stringify(mensajes[i]));
                    }
                } catch (err) {
                    mensajes[i].estado = err.message.includes("Session closed") ? "Error: Sesión cerrada" : err.message.includes("wid error") ? "Error: Número no válido" : "Error: " + err.message;
                    console.log(bot + "ERROR ENVIANDO MENSAJE A " + numero + ": " + err);
                    if (err.message.includes("Session closed")) {
                        session_closed = true;
                    }
                }

                validar_numero_.push(mensajes[i]);
                await new Promise(resolve => setTimeout(resolve, intervalo_mensaje));
            }

            // Notificar resultados parciales si hay url_notificacion
            if (url_notificacion && (i % cantidad_a_notificar === 0 || i + 1 === mensajes.length)) {
                console.log(bot + "SE NOTIFICA " + i);
                console.log(bot + "RESULTADOS: " + JSON.stringify(validar_numero_));
                try {
                    let response_end = await axios.post(url_notificacion, { op: "resultado", mensajes: validar_numero_ });
                    console.log(bot + "NOTIFICACIÓN ENVIADA: " + JSON.stringify(response_end.data));
                    validar_numero_ = [];
                } catch (err) {
                    console.log(bot + "ERROR EN NOTIFICACIÓN: " + err);
                }
            }
        }

        if (session_closed) {
            return getStandardResponsePost(1, "No se puede inicializar la sesión enviada de WhatsApp, genere un nuevo token", []);
        } else {
            return getStandardResponsePost(0, "OK", validar_numero_);
        }
    }
}
module.exports = WhatsappAnlusoft;