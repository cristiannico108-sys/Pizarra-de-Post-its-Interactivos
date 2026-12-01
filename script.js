import { addDoc, deleteDoc, doc, getDocs, query, where, updateDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import {
    signInWithPopup,
    signOut,
    onAuthStateChanged,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { db, notasRef, auth, provider } from "./firebase_config.js";

/* ==================================================
                VARIABLES GLOBALES
   ================================================== */
var btnCrear = document.getElementById("btn-crear");
var pizarra = document.getElementById("pizarra");

// Modal de LOGIN
var modalLogin = document.getElementById("modal-login");
var inputEmail = document.getElementById("input-email");
var inputPassword = document.getElementById("input-password");
var btnLoginEmail = document.getElementById("btn-login-email");
var btnRegistroEmail = document.getElementById("btn-registro-email");
var btnGoogleLogin = document.getElementById("btn-google-login");
var btnLogout = document.getElementById("btn-logout");
var mensajeErrorLogin = document.getElementById("mensaje-error-login");

// Modal de REGISTRO
var modalRegistro = document.getElementById("modal-registro");
var inputEmailRegistro = document.getElementById("input-email-registro");
var inputPasswordRegistro = document.getElementById("input-password-registro");
var inputPasswordConfirmar = document.getElementById("input-password-confirmar");
var btnConfirmarRegistro = document.getElementById("btn-confirmar-registro");
var btnVolverLogin = document.getElementById("btn-volver-login");
var mensajeErrorRegistro = document.getElementById("mensaje-error-registro");

// Modal de CREAR
var modalCrear = document.getElementById("modal-crear");
var btnCancelarCrear = document.getElementById("btn-cancelar-crear");
var btnGuardarCrear = document.getElementById("btn-guardar-crear");

// Modal de EDICIÓN
var modalEdicion = document.getElementById("modal-edicion");
var btnCancelarEdicion = document.getElementById("btn-cancelar-edicion");
var btnGuardar = document.getElementById("btn-guardar");

// Modal de BORRADO
var modalBorrar = document.getElementById("modal-borrar");
var btnConfirmarBorrar = document.getElementById("btn-confirmar-borrar");
var btnCancelarBorrar = document.getElementById("btn-cancelar-borrar");

// Variables de estado
var notaABorrar = null;
var notaAEditar = null;
var posInicialLeft = 0;
var posInicialTop = 0;

/* ==================================================
        RENDERIZADO Y CONSULTAS A FIRESTORE
   ================================================== */
function limpiarPizarra() {
    var notasEnPantalla = document.querySelectorAll("#postIt, .post-it");
    notasEnPantalla.forEach(function(nota) {
        nota.remove();
    });
}

function dibujarPostIt(id, texto, color, posX, posY) {
    var nuevaNota = document.createElement("div");
    nuevaNota.className = "post-it";
    nuevaNota.style.backgroundColor = color;
    nuevaNota.style.left = `${posX}px`;
    nuevaNota.style.top = `${posY}px`;
    nuevaNota.dataset.id = id;
    nuevaNota.dataset.color = color;

    var parrafo = document.createElement("p");
    parrafo.innerText = texto;

    nuevaNota.appendChild(parrafo);
    pizarra.appendChild(nuevaNota);

    hacerArrastrable(nuevaNota);
}

async function cargarNotasUsuario(uid) {
    limpiarPizarra();
    try {
        var consulta = query(notasRef, where("uid", "==", uid));
        var snapshot = await getDocs(consulta);

        limpiarPizarra();

        snapshot.forEach(function(documento) {
            var datos = documento.data();
            dibujarPostIt(
                documento.id,
                datos.texto,
                datos.color,
                datos.coordenadaX,
                datos.coordenadaY
            );
        });
    } catch (error) {
        console.error("Error al cargar las notas del usuario:", error);
    }
}

/* ==================================================
        AUTENTICACIÓN (LOGIN, REGISTRO Y GOOGLE)
   ================================================== */
// El segundo parámetro usa un valor por defecto (= mensajeErrorLogin):
// permite reutilizar esta misma función tanto en el modal de login como en el de registro
function mostrarErrorAuth(codigoError, elementoMensaje = mensajeErrorLogin) {
    console.error("Código de error Firebase Auth:", codigoError);
    // Firebase devuelve códigos técnicos (error.code); los traducimos a mensajes claros para el usuario
    switch (codigoError) {
        case "auth/operation-not-allowed":
            elementoMensaje.innerText = "Activa 'Correo electrónico/contraseña' en Firebase Console.";
            break;
        case "auth/invalid-email":
            elementoMensaje.innerText = "El formato del correo no es válido.";
            break;
        case "auth/user-not-found":
        case "auth/wrong-password":
        case "auth/invalid-credential":
            elementoMensaje.innerText = "Correo o contraseña incorrectos.";
            break;
        case "auth/email-already-in-use":
            elementoMensaje.innerText = "Este correo ya está registrado (o vinculado a Google).";
            break;
        case "auth/weak-password":
            elementoMensaje.innerText = "La contraseña debe tener al menos 6 caracteres.";
            break;
        default:
            elementoMensaje.innerText = "Error: " + codigoError;
    }
}

// Inicia sesión con una cuenta ya existente; si es correcto, dispara onAuthStateChanged
btnLoginEmail.addEventListener("click", async function() {
    mensajeErrorLogin.innerText = "";
    let email = inputEmail.value.trim();
    let password = inputPassword.value;

    if (email === "" || password === "") {
        mensajeErrorLogin.innerText = "Rellena el correo y la contraseña.";
        return;
    }

    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
        mostrarErrorAuth(error.code, mensajeErrorLogin);
    }
});

// No registra todavía: solo intercambia la visibilidad de los modales y limpia campos previos
btnRegistroEmail.addEventListener("click", function() {
    mensajeErrorLogin.innerText = "";
    mensajeErrorRegistro.innerText = "";
    inputEmailRegistro.value = "";
    inputPasswordRegistro.value = "";
    inputPasswordConfirmar.value = "";

    modalLogin.style.display = "none";
    modalRegistro.style.display = "flex";
});

btnVolverLogin.addEventListener("click", function() {
    modalRegistro.style.display = "none";
    modalLogin.style.display = "flex";
});

// Ejecuta el alta real en Firebase tras validar en cliente que ambas contraseñas coinciden
btnConfirmarRegistro.addEventListener("click", async function() {
    mensajeErrorRegistro.innerText = "";
    let email = inputEmailRegistro.value.trim();
    let password = inputPasswordRegistro.value;
    let confirmar = inputPasswordConfirmar.value;

    if (email === "" || password === "" || confirmar === "") {
        mensajeErrorRegistro.innerText = "Rellena todos los campos.";
        return;
    }

    if (password !== confirmar) {
        mensajeErrorRegistro.innerText = "Las contraseñas no coinciden.";
        return;
    }

    try {
        // Crea el usuario en Firebase Authentication e inicia su sesión automáticamente,
        // lo que activa onAuthStateChanged para cerrar los modales y cargar su pizarra vacía
        await createUserWithEmailAndPassword(auth, email, password);
    } catch (error) {
        mostrarErrorAuth(error.code, mensajeErrorRegistro);
    }
});

// Iniciar sesión con Google
btnGoogleLogin.addEventListener("click", async function() {
    mensajeErrorLogin.innerText = "";
    try {
        await signInWithPopup(auth, provider);
    } catch (error) {
        console.error("Error al iniciar sesión con Google:", error);
        mensajeErrorLogin.innerText = "No se pudo iniciar sesión con Google.";
    }
});

// Cerrar sesión
btnLogout.addEventListener("click", async function() {
    limpiarPizarra();
    try {
        await signOut(auth);
    } catch (error) {
        console.error("Error al cerrar sesión:", error);
    }
});

// Observador en tiempo real del estado de sesión
onAuthStateChanged(auth, async function(usuario) {
    if (usuario) {
        inputEmail.value = "";
        inputPassword.value = "";
        inputEmailRegistro.value = "";
        inputPasswordRegistro.value = "";
        inputPasswordConfirmar.value = "";
        modalLogin.style.display = "none";
        modalRegistro.style.display = "none";
        btnLogout.style.display = "block";
        await cargarNotasUsuario(usuario.uid);
    } else {
        limpiarPizarra();
        modalRegistro.style.display = "none";
        modalLogin.style.display = "flex";
        btnLogout.style.display = "none";
    }
});

/* ==================================================
        MODALES CREAR / EDITAR
   ================================================== */
btnCrear.addEventListener("click", function() {
    document.getElementById("input-texto-crear").value = "";
    document.getElementById("input-color-crear").value = "#fffa65";
    modalCrear.style.display = "flex";
});

btnCancelarCrear.addEventListener("click", function() {
    modalCrear.style.display = "none";
});

function abrirModalEdicion(elem) {
    notaAEditar = elem;
    document.getElementById("input-texto").value = elem.querySelector("p").innerText;
    document.getElementById("input-color").value = elem.dataset.color || "#fffa65";
    modalEdicion.style.display = "flex";
}

btnCancelarEdicion.addEventListener("click", function() {
    modalEdicion.style.display = "none";
    notaAEditar = null;
});

btnGuardar.addEventListener("click", async function() {
    if (!notaAEditar) return;

    let nuevoTexto = document.getElementById("input-texto").value;
    let nuevoColor = document.getElementById("input-color").value;

    if (nuevoTexto.trim() === "") {
        alert("Escribe algo antes de guardar.");
        return;
    }

    let idNota = notaAEditar.dataset.id;

    try {
        if (idNota) {
            await updateDoc(doc(db, "Post-It", idNota), {
                texto: nuevoTexto,
                color: nuevoColor
            });
        }

        notaAEditar.querySelector("p").innerText = nuevoTexto;
        notaAEditar.style.backgroundColor = nuevoColor;
        notaAEditar.dataset.color = nuevoColor;

        modalEdicion.style.display = "none";
        notaAEditar = null;
    } catch (error) {
        console.error("Error al actualizar la nota:", error);
    }
});

/* ==================================================
        ARRASTRE DEL BOTÓN FLOTANTE (+)
   ================================================== */
var offsetX, offsetY;

btnCrear.addEventListener("touchstart", (e) => {
    let rect = btnCrear.getBoundingClientRect();
    offsetX = e.touches[0].clientX - rect.left;
    offsetY = e.touches[0].clientY - rect.top;
});

btnCrear.addEventListener("touchmove", (e) => {
    e.preventDefault();
    let toque = e.touches[0];

    btnCrear.style.bottom = "auto";
    btnCrear.style.right = "auto";

    btnCrear.style.top = `${toque.clientY - offsetY}px`;
    btnCrear.style.left = `${toque.clientX - offsetX}px`;
});

/* ==================================================
        DRAG & DROP, SWIPE Y TOQUE DE EDICIÓN
   ================================================== */
function hacerArrastrable(elem) {
    var offsetX, offsetY;
    var startX = 0;
    var startY = 0;
    var startTime = 0;

    elem.addEventListener("touchstart", function(e) {
        let rect = elem.getBoundingClientRect();
        offsetX = e.touches[0].clientX - rect.left;
        offsetY = e.touches[0].clientY - rect.top;

        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        startTime = Date.now();

        elem.classList.remove("restituir-posicion");
    });

    elem.addEventListener("touchmove", function(e) {
        e.preventDefault();
        let toque = e.touches[0];

        elem.style.left = `${toque.clientX - offsetX}px`;
        elem.style.top = `${toque.clientY - offsetY}px`;
    });

    elem.addEventListener("touchend", function(e) {
        let toque = e.changedTouches[0];
        let deltaX = toque.clientX - startX;
        let deltaY = toque.clientY - startY;
        let deltaTime = Date.now() - startTime;

        let esSwipeHorizontal = Math.abs(deltaX) > 90 && Math.abs(deltaY) < 60 && deltaTime < 400;
        let esToqueCorto = Math.abs(deltaX) < 10 && Math.abs(deltaY) < 10 && deltaTime < 300;

        if (esSwipeHorizontal) {
            notaABorrar = elem;
            posInicialLeft = startX - offsetX;
            posInicialTop = startY - offsetY;

            modalBorrar.style.display = "flex";
        } else if (esToqueCorto) {
            abrirModalEdicion(elem);
        }
    });

    elem.addEventListener("dblclick", function() {
        abrirModalEdicion(elem);
    });
}

/* ==================================================
        CONFIRMACIÓN DE BORRADO Y RESTITUCIÓN
   ================================================== */
btnConfirmarBorrar.addEventListener("click", async function() {
    if (notaABorrar) {
        let idNota = notaABorrar.dataset.id;

        try {
            if (idNota) {
                await deleteDoc(doc(db, "Post-It", idNota));
            }
            notaABorrar.remove();
        } catch (error) {
            console.error("Error al eliminar la nota:", error);
        }
    }

    modalBorrar.style.display = "none";
    notaABorrar = null;
});

btnCancelarBorrar.addEventListener("click", function() {
    if (notaABorrar) {
        notaABorrar.classList.add("restituir-posicion");
        notaABorrar.style.left = `${posInicialLeft}px`;
        notaABorrar.style.top = `${posInicialTop}px`;
    }

    modalBorrar.style.display = "none";
    notaABorrar = null;
});

/* ==================================================
        CREACIÓN Y PERSISTENCIA EN FIRESTORE
   ================================================== */
btnGuardarCrear.addEventListener("click", async function() {
    let texto = document.getElementById("input-texto-crear").value;
    let colorSeleccionado = document.getElementById("input-color-crear").value;

    if (texto.trim() === "") {
        alert("Escribe algo antes de guardar.");
        return;
    }

    let posX = 50;
    let posY = 100;

    try {
        let docRef = await addDoc(notasRef, {
            texto: texto,
            color: colorSeleccionado,
            coordenadaX: posX,
            coordenadaY: posY,
            uid: auth.currentUser ? auth.currentUser.uid : null
        });

        dibujarPostIt(docRef.id, texto, colorSeleccionado, posX, posY);
        modalCrear.style.display = "none";

    } catch (error) {
        console.error("Error al guardar en Firestore:", error);
    }
});