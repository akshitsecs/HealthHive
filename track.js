/* ==========================================
   HEALTHHIVE — QUEUE TRACKING & LOOKUP (track.js)
   ========================================== */

(function () {
    "use strict";

    const HH = window.HealthHive;

    const tabToken = document.getElementById("tabToken");
    const tabHistory = document.getElementById("tabHistory");
    const tokenPanel = document.getElementById("tokenPanel");
    const historyPanel = document.getElementById("historyPanel");

    const trackForm = document.getElementById("trackForm");
    const tokenInput = document.getElementById("tokenInput");
    const tokenResult = document.getElementById("tokenResult");

    const lookupForm = document.getElementById("lookupForm");
    const contactInput = document.getElementById("contactInput");
    const lookupResult = document.getElementById("lookupResult");

    let activeToken = "";
    let activeLookupQuery = "";

    /* ------------------------------------------
       TAB SWITCHING
       ------------------------------------------ */

    function switchTab(mode) {
        const isTokenMode = mode === "token";
        tabToken.classList.toggle("active", isTokenMode);
        tabToken.setAttribute("aria-selected", String(isTokenMode));
        tokenPanel.hidden = !isTokenMode;

        tabHistory.classList.toggle("active", !isTokenMode);
        tabHistory.setAttribute("aria-selected", String(!isTokenMode));
        historyPanel.hidden = isTokenMode;
    }

    /* ------------------------------------------
       TOKEN TRACKING
       ------------------------------------------ */

    function renderMessage(container, text, isError) {
        container.replaceChildren();
        const msg = document.createElement("div");
        msg.className = "track-message" + (isError ? " error" : "");
        msg.textContent = text;
        container.appendChild(msg);
    }

    function buildStepper(status) {
        const stepper = document.createElement("div");
        stepper.className = "status-stepper";

        const steps = ["Booked", "Waiting", "In Progress", "Completed"];
        let activeIdx = 0;
        if (status === "Waiting") activeIdx = 1;
        else if (status === "In Progress") activeIdx = 2;
        else if (status === "Completed") activeIdx = 3;

        steps.forEach(function (label, idx) {
            const item = document.createElement("div");
            item.className = "step-item";

            if (status !== "Cancelled") {
                if (idx < activeIdx || (status === "Completed" && idx === 3)) {
                    item.classList.add("done");
                } else if (idx === activeIdx) {
                    item.classList.add("current");
                }
            }

            const dot = document.createElement("div");
            dot.className = "step-dot";
            dot.textContent = idx < activeIdx || (status === "Completed" && idx === 3) ? "✓" : String(idx + 1);

            const caption = document.createElement("span");
            caption.textContent = label;

            item.appendChild(dot);
            item.appendChild(caption);
            stepper.appendChild(item);
        });

        return stepper;
    }

    function cancelPatientAppointment(token) {
        const confirmed = confirm(
            "Are you sure you want to cancel appointment " + token + "?"
        );
        if (!confirmed) return;

        const appointments = HH.getAppointments();
        const target = appointments.find(function (a) {
            return a.token.toUpperCase() === token.toUpperCase();
        });

        if (!target || target.status !== "Waiting") {
            HH.showToast("Only waiting appointments can be cancelled.", "error");
            return;
        }

        target.status = "Cancelled";
        target.updatedAt = new Date().toISOString();
        HH.saveAppointments(appointments);

        HH.showToast("Appointment " + target.token + " has been cancelled.", "info");
        renderTokenPass(target.token);
        if (activeLookupQuery) {
            renderPatientLookup(activeLookupQuery);
        }
    }

    function renderTokenPass(tokenQuery) {
        const token = String(tokenQuery || "").trim().toUpperCase();
        activeToken = token;

        if (!token) {
            renderMessage(tokenResult, "Please enter your token number (e.g. HH001).", true);
            return;
        }

        const appointments = HH.getAppointments();
        const appointment = appointments.find(function (a) {
            return String(a.token || "").toUpperCase() === token;
        });

        if (!appointment) {
            renderMessage(
                tokenResult,
                "No appointment found for token \"" + token + "\". Please verify the code or check My Appointments.",
                true
            );
            return;
        }

        const queueInfo = HH.getQueueStatusForAppointment(appointments, appointment);

        tokenResult.replaceChildren();

        const pass = document.createElement("article");
        pass.className = "token-pass";

        // Top banner
        const top = document.createElement("div");
        top.className = "token-pass-top";

        const tokenBlock = document.createElement("div");
        const small = document.createElement("small");
        small.textContent = "Digital Token";
        const tokenStrong = document.createElement("strong");
        tokenStrong.textContent = appointment.token;
        tokenBlock.appendChild(small);
        tokenBlock.appendChild(tokenStrong);

        top.appendChild(tokenBlock);
        top.appendChild(HH.createStatusBadge(appointment.status));
        pass.appendChild(top);

        // Live queue highlight
        const callout = document.createElement("div");
        callout.className = "queue-callout";

        const posBox = document.createElement("div");
        posBox.className = "queue-callout-box";
        const posLabel = document.createElement("span");
        posLabel.textContent = "Queue Position";
        const posVal = document.createElement("strong");
        posVal.textContent = queueInfo.positionText;
        posBox.appendChild(posLabel);
        posBox.appendChild(posVal);

        const waitBox = document.createElement("div");
        waitBox.className = "queue-callout-box";
        const waitLabel = document.createElement("span");
        waitLabel.textContent = "Estimated Wait";
        const waitVal = document.createElement("strong");
        waitVal.textContent = queueInfo.waitingText;
        waitBox.appendChild(waitLabel);
        waitBox.appendChild(waitVal);

        callout.appendChild(posBox);
        callout.appendChild(waitBox);
        pass.appendChild(callout);

        // Stepper (only for non-cancelled flow)
        if (appointment.status !== "Cancelled") {
            pass.appendChild(buildStepper(appointment.status));
        }

        // Appointment details grid
        const dl = document.createElement("dl");
        dl.className = "pass-details";

        const fields = [
            ["Patient Name", appointment.patientName],
            ["Department", appointment.department],
            ["Doctor", appointment.doctor],
            ["Date", HH.formatDateDisplay(appointment.date)],
            ["Time Slot", HH.formatTime12Hour(appointment.time)],
            ["Contact", appointment.phone || appointment.email || "-"]
        ];

        fields.forEach(function (pair) {
            const group = document.createElement("div");
            const dt = document.createElement("dt");
            const dd = document.createElement("dd");
            dt.textContent = pair[0];
            dd.textContent = pair[1];
            group.appendChild(dt);
            group.appendChild(dd);
            dl.appendChild(group);
        });

        pass.appendChild(dl);

        // Footer with live sync indicator and optional Cancel button
        const footer = document.createElement("div");
        footer.className = "pass-footer";

        const syncNote = document.createElement("span");
        syncNote.className = "live-sync-note";
        syncNote.textContent = "Updates automatically when the hospital queue progresses.";
        footer.appendChild(syncNote);

        if (appointment.status === "Waiting") {
            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.className = "btn btn-outline btn-sm";
            cancelBtn.textContent = "Cancel Appointment";
            cancelBtn.addEventListener("click", function () {
                cancelPatientAppointment(appointment.token);
            });
            footer.appendChild(cancelBtn);
        }

        pass.appendChild(footer);
        tokenResult.appendChild(pass);
    }

    /* ------------------------------------------
       PATIENT APPOINTMENT HISTORY LOOKUP
       ------------------------------------------ */

    function renderPatientLookup(queryStr) {
        const cleaned = String(queryStr || "").trim().toLowerCase();
        activeLookupQuery = cleaned;

        if (!cleaned) {
            renderMessage(lookupResult, "Enter your 10-digit phone number or email address.", true);
            return;
        }

        const appointments = HH.getAppointments();
        const matches = appointments
            .filter(function (apt) {
                const phoneMatch = String(apt.phone || "").trim().toLowerCase() === cleaned;
                const emailMatch = String(apt.email || "").trim().toLowerCase() === cleaned;
                return phoneMatch || emailMatch;
            })
            .sort(function (a, b) {
                return HH.compareAppointments(b, a);
            });

        if (matches.length === 0) {
            renderMessage(
                lookupResult,
                "No appointments found matching that phone number or email address.",
                false
            );
            return;
        }

        lookupResult.replaceChildren();
        const list = document.createElement("div");
        list.className = "lookup-list";

        matches.forEach(function (apt) {
            const card = document.createElement("div");
            card.className = "lookup-item";

            const meta = document.createElement("div");
            meta.className = "lookup-meta";

            const title = document.createElement("strong");
            title.textContent = apt.token + " — " + apt.department + " (" + apt.doctor + ")";

            const sub = document.createElement("p");
            sub.textContent =
                apt.patientName + " • " +
                HH.formatDateDisplay(apt.date) + " at " +
                HH.formatTime12Hour(apt.time);

            meta.appendChild(title);
            meta.appendChild(sub);

            const actions = document.createElement("div");
            actions.className = "lookup-actions";
            actions.appendChild(HH.createStatusBadge(apt.status));

            const viewBtn = document.createElement("button");
            viewBtn.type = "button";
            viewBtn.className = "btn btn-outline btn-sm";
            viewBtn.textContent = "View Pass";
            viewBtn.addEventListener("click", function () {
                tokenInput.value = apt.token;
                switchTab("token");
                renderTokenPass(apt.token);
            });

            actions.appendChild(viewBtn);
            card.appendChild(meta);
            card.appendChild(actions);
            list.appendChild(card);
        });

        lookupResult.appendChild(list);
    }

    /* ------------------------------------------
       EVENTS & URL PARAM AUTO-TRACK
       ------------------------------------------ */

    tabToken.addEventListener("click", function () {
        switchTab("token");
    });

    tabHistory.addEventListener("click", function () {
        switchTab("history");
    });

    trackForm.addEventListener("submit", function (event) {
        event.preventDefault();
        renderTokenPass(tokenInput.value);
    });

    lookupForm.addEventListener("submit", function (event) {
        event.preventDefault();
        renderPatientLookup(contactInput.value);
    });

    // Real-time update across tabs when admin calls/completes patients
    window.addEventListener("storage", function (e) {
        if (e.key !== HH.STORAGE_KEY) return;
        if (activeToken) renderTokenPass(activeToken);
        if (activeLookupQuery) renderPatientLookup(activeLookupQuery);
    });

    // Auto-track if ?token=... is provided in the URL
    const params = new URLSearchParams(window.location.search);
    const tokenParam = params.get("token");
    if (tokenParam) {
        tokenInput.value = tokenParam;
        renderTokenPass(tokenParam);
    }
})();
