/* ==========================================
   HEALTHHIVE — APPOINTMENT HISTORY (history.js)
   ========================================== */

(function () {
    "use strict";

    const HH = window.HealthHive;

    // Enforce admin authentication
    if (!HH.requireAdminAuth()) return;

    const historyContainer = document.getElementById("appointmentHistory");
    const totalArchivedEl = document.getElementById("totalArchived");
    const completedArchivedEl = document.getElementById("completedArchived");
    const cancelledArchivedEl = document.getElementById("cancelledArchived");

    const searchInput = document.getElementById("historySearch");
    const deptFilter = document.getElementById("historyDeptFilter");
    const statusFilter = document.getElementById("historyStatusFilter");
    const exportBtn = document.getElementById("exportHistoryBtn");
    const logoutBtn = document.getElementById("logoutBtn");

    function initDepartmentFilter() {
        HH.DEPARTMENTS.forEach(function (dept) {
            const option = document.createElement("option");
            option.value = dept;
            option.textContent = dept;
            deptFilter.appendChild(option);
        });
    }

    function getArchivedAppointments() {
        return HH.getAppointments()
            .filter(function (apt) {
                return apt.status === "Completed" || apt.status === "Cancelled";
            })
            .sort(function (a, b) {
                const timeA = String(a.updatedAt || a.date || "");
                const timeB = String(b.updatedAt || b.date || "");
                return timeB.localeCompare(timeA);
            });
    }

    function getFilteredHistory(archived) {
        const query = searchInput.value.trim().toLowerCase();
        const dept = deptFilter.value;
        const status = statusFilter.value;

        return archived.filter(function (apt) {
            if (dept !== "all" && apt.department !== dept) return false;
            if (status !== "all" && apt.status !== status) return false;

            if (query) {
                const haystack = [
                    apt.token,
                    apt.patientName,
                    apt.phone,
                    apt.email,
                    apt.doctor,
                    apt.department
                ]
                    .join(" ")
                    .toLowerCase();
                if (!haystack.includes(query)) return false;
            }

            return true;
        });
    }

    function renderHistory() {
        const archived = getArchivedAppointments();

        totalArchivedEl.textContent = archived.length;
        completedArchivedEl.textContent = archived.filter(function (a) {
            return a.status === "Completed";
        }).length;
        cancelledArchivedEl.textContent = archived.filter(function (a) {
            return a.status === "Cancelled";
        }).length;

        const filtered = getFilteredHistory(archived);

        historyContainer.replaceChildren();

        if (filtered.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty-history";
            empty.textContent =
                archived.length === 0
                    ? "No completed or cancelled appointments yet."
                    : "No history records match your search or filters.";
            historyContainer.appendChild(empty);
            return;
        }

        const table = document.createElement("table");
        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");

        ["Token", "Patient Name", "Phone", "Department", "Doctor", "Date", "Time", "Status"].forEach(
            function (label) {
                const th = document.createElement("th");
                th.textContent = label;
                headerRow.appendChild(th);
            }
        );

        thead.appendChild(headerRow);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");

        filtered.forEach(function (apt) {
            const row = document.createElement("tr");

            const tokenTd = document.createElement("td");
            const strong = document.createElement("strong");
            strong.textContent = apt.token || "-";
            tokenTd.appendChild(strong);
            row.appendChild(tokenTd);

            [
                apt.patientName,
                apt.phone || "-",
                apt.department,
                apt.doctor,
                HH.formatDateDisplay(apt.date),
                HH.formatTime12Hour(apt.time)
            ].forEach(function (val) {
                const td = document.createElement("td");
                td.textContent = val || "-";
                row.appendChild(td);
            });

            const statusTd = document.createElement("td");
            statusTd.appendChild(HH.createStatusBadge(apt.status));
            row.appendChild(statusTd);

            tbody.appendChild(row);
        });

        table.appendChild(tbody);
        historyContainer.appendChild(table);
    }

    logoutBtn.addEventListener("click", HH.logoutAdmin);
    searchInput.addEventListener("input", renderHistory);
    deptFilter.addEventListener("change", renderHistory);
    statusFilter.addEventListener("change", renderHistory);

    exportBtn.addEventListener("click", function () {
        const archived = getArchivedAppointments();
        if (archived.length === 0) {
            HH.showToast("No history records available to export.", "error");
            return;
        }
        HH.exportAppointmentsCSV(archived, "healthhive-history.csv");
        HH.showToast("Exported " + archived.length + " history records to CSV.", "success");
    });

    window.addEventListener("storage", function (e) {
        if (e.key === HH.STORAGE_KEY) {
            renderHistory();
        }
    });

    initDepartmentFilter();
    renderHistory();
})();
