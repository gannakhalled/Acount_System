// ==========================================
// 1. Storage Management
// ==========================================
const getData = (key) => JSON.parse(localStorage.getItem(key) || '[]');
const setData = (key, data) => localStorage.setItem(key, JSON.stringify(data));

// ==========================================
// 2. إدارة الحسابات
// ==========================================

function saveAccount() {
    const code = document.getElementById('accCode').value.trim();
    const name = document.getElementById('accName').value.trim();
    const type = document.getElementById('accType').value;

    if (!code || !name) return alert('الرجاء إدخال كود واسم الحساب!');
    if (!/^\d+$/.test(code)) return alert('❌ خطأ: كود الحساب يجب أن يتكون من أرقام فقط!');

    let accounts = getData('accountsData');

    // ==========================================
    // الضابط المحاسبي: التحقق من وجود أب مناسب
    // ==========================================
    if (code.length > 1) {
        // بنفتش لو فيه أي حساب موجود كوده بيكون بادئة للكود الجديد
        // مثلاً لو الكود 101001، بيقبل لو فيه 1 أو 10 أو 101 أو 1010 أو 10100 كلهم صح
        let parentExists = accounts.some(a => {
            let parentCode = a.code.toString();
            return code.startsWith(parentCode) && parentCode !== code && parentCode.length < code.length;
        });

        if (!parentExists) {
            return alert(`❌ خطأ في هيكل الشجرة:\nالكود [${code}] لا ينتمي لأي حساب أب موجود حالياً.\nيجب إضافة حساب أب أولاً (كوده يكون بادئة لهذا الكود).`);
        }
    } else {
        // لو الكود طوله 1 (يعني حساب رئيسي زي 1، 2، 3، 4، 5)
        const rootCodes = ['1', '2', '3', '4', '5'];
        if (!rootCodes.includes(code)) {
            return alert('❌ الأكواد الرئيسية يجب أن تبدأ بالأرقام المعيارية (1 للأصول، 2 للخصوم، إلخ).');
        }
    }

    // --- التحقق من النوع (الاسكيمة) ---
    let parents = accounts.filter(a => code.startsWith(a.code.toString()) && a.code.toString() !== code.toString());
    if (parents.length > 0) {
        parents.sort((a, b) => b.code.toString().length - a.code.toString().length);
        let directParent = parents[0];
        if (directParent.type !== type) {
            return alert(`❌ تضارب في النوع:\nالحساب الأب "${directParent.name}" نوعه (${directParent.type}).\nلا يمكن إضافة حساب ابن بنوع مختلف!`);
        }
    }

    let existingIndex = accounts.findIndex(a => a.code.toString() === code.toString());
    let badge = type === 'ASSET' ? 'badge-asset' : (type === 'REVENUE' ? 'badge-revenue' : (type === 'EXPENSE' ? 'badge-expense' : 'badge-equity'));

    // الحساب الجديد دايما بيبدأ بأرصدة صفر - الأرصدة الافتتاحية تتعدل من ميزان المراجعة فقط
    let opDebit = 0, opCredit = 0;
    if (existingIndex >= 0) {
        // لو تعديل على حساب موجود، نحتفظ بأرصدته الافتتاحية القديمة
        opDebit = parseFloat(accounts[existingIndex].opDebit) || 0;
        opCredit = parseFloat(accounts[existingIndex].opCredit) || 0;
    }

    let newAcc = { code, name, type, badgeClass: badge, opDebit, opCredit };

    if (existingIndex >= 0) accounts[existingIndex] = newAcc;
    else accounts.push(newAcc);

    setData('accountsData', accounts);
    
    // تنظيف الحقول
    document.getElementById('accCode').value = '';
    document.getElementById('accName').value = '';
    
    displayAccounts();
}

function displayAccounts() {
    const tbody = document.getElementById('accountsBody');
    if (!tbody) return;
    const accounts = getData('accountsData');
    
    tbody.innerHTML = ""; 
    if (accounts.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:var(--ink-muted);padding:32px;">No accounts yet. Add one above or import a CSV file.</td></tr>';
        return;
    }

    tbody.innerHTML = accounts.map(acc => {
        const isParent = accounts.some(c => c.code.toString() !== acc.code.toString() && c.code.toString().startsWith(acc.code.toString()));
        const historyBtn = !isParent
            ? `<span onclick="showAccountHistory('${acc.code.toString().trim()}')" title="Show History" style="cursor:pointer;color:var(--gold);font-size:12px;font-weight:600;text-decoration:underline;text-underline-offset:3px;"><i class="fas fa-clock-rotate-left" style="margin-right:4px;"></i>History</span>`
            : '';
        return `
        <tr>
            <td><span class="badge-code">${acc.code}</span>${isParent ? ' <span style="font-size:9px;color:var(--ink-muted);font-weight:500;margin-left:4px;">parent</span>' : ''}</td>
            <td style="font-weight:600;color:var(--ink);">${acc.name}</td>
            <td style="text-align:center;"><span class="${acc.badgeClass}">${acc.type}</span></td>
            <td style="text-align:center; display:flex; gap:6px; justify-content:center; align-items:center;">
                ${historyBtn}
                <button class="btn-sm-delete" onclick="deleteAcc('${acc.code.toString().trim()}')"><i class="fas fa-trash"></i></button>
            </td>
        </tr>`;
    }).join('');
}

function editAccount(codeToEdit) {
    const accounts = getData('accountsData');
    const acc = accounts.find(a => a.code.toString().trim() === codeToEdit.toString().trim());
    if (acc) {
        document.getElementById('accCode').value = acc.code;
        document.getElementById('accName').value = acc.name;
        document.getElementById('accType').value = acc.type;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

function deleteAcc(code) {
    let accounts = getData('accountsData');
    let entries = getData('journalData');
    
    // منع حذف الحسابات الفرعية (الحسابات التي لها أبناء)
    let hasChildren = accounts.some(a => a.code.toString() !== code.toString() && a.code.toString().startsWith(code.toString()));
    if (hasChildren) {
        return alert(`❌ حماية النظام: لا يمكن حذف الحساب [${code}]!\nهذا الحساب له حسابات فرعية تابعة له.\nالرجاء حذف الحسابات الفرعية أولاً.`);
    }

    // منع الحذف لو الحساب مستخدم في أي قيد
    let isUsedInJournal = false;
    entries.forEach(entry => {
        if(entry.lines) {
            entry.lines.forEach(line => {
                if(line.code.toString() === code.toString()) {
                    isUsedInJournal = true;
                }
            });
        }
    });
    
    if (isUsedInJournal) {
        return alert(`❌ حماية النظام: لا يمكن حذف الحساب [${code}]!\nهذا الحساب تم استخدامه في قيود اليومية.\nالرجاء حذف القيود المرتبطة به أولاً.`);
    }

    if (confirm('هل أنت متأكد من حذف هذا الحساب نهائياً؟')) {
        accounts = accounts.filter(a => a.code.toString() !== code.toString());
        setData('accountsData', accounts);
        displayAccounts();
    }
}

function processCSV() {
    const fileInput = document.getElementById('csvFileInput');
    if (!fileInput.files[0]) return alert('الرجاء اختيار ملف CSV أولاً');

    const reader = new FileReader();
    reader.onload = (e) => {
        const rows = e.target.result.split('\n');
        let accounts = [];
        rows.forEach((row, index) => {
            if (row.trim() === '' || index === 0) return;
            const cols = row.split(',');
            if (cols.length >= 2) {
                let code = cols[0].trim(), name = cols[1].trim();
                let type = 'EQUITY', badge = 'badge-equity';
                if (code.startsWith('1')) { type = 'ASSET'; badge = 'badge-asset'; }
                else if (code.startsWith('2')) { type = 'LIABILITY'; badge = 'badge-equity'; }
                else if (code.startsWith('4')) { type = 'REVENUE'; badge = 'badge-revenue'; }
                else if (code.startsWith('3') || code.startsWith('5')) { type = 'EXPENSE'; badge = 'badge-expense'; }
                accounts.push({ code, name, type, badgeClass: badge, opDebit: 0, opCredit: 0 });
            }
        });
        setData('accountsData', accounts);
        alert('تم الاستيراد بنجاح!');
        location.reload();
    };
    reader.readAsText(fileInput.files[0], 'UTF-8');
}

// ==========================================
// 3. صفحة القيود (Journal Entry) - متحصنة ضد الأخطاء
// ==========================================
function populateDatalist() {
    const datalist = document.getElementById('accountsList');
    if (!datalist) return;
    const accounts = getData('accountsData');
    // نعرض فقط الحسابات الفرعية (اللي معندهاش أبناء) - الحسابات الأب مينفعش يتسجل بيها
    const leafAccounts = accounts.filter(a => 
        !accounts.some(child => child.code.toString() !== a.code.toString() && child.code.toString().startsWith(a.code.toString()))
    );
    datalist.innerHTML = leafAccounts.map(a => `<option value="${a.code}">${a.name}</option>`).join('');
}

function addJournalLine() {
    const tbody = document.getElementById('journalBody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td><input type="text" list="accountsList" class="form-input code-input" placeholder="e.g. 101001" oninput="fetchAcc(this)"></td>
        <td><input type="text" class="form-input name-input" readonly></td>
        <td><input type="text" class="form-input type-input" readonly></td>
        <td><input type="number" class="form-input debit-input" value="0.00" oninput="calcTotals()"></td>
        <td><input type="number" class="form-input credit-input" value="0.00" oninput="calcTotals()"></td>
    `;
    tbody.appendChild(tr);
}

function fetchAcc(input) {
    const accounts = getData('accountsData');
    const acc = accounts.find(a => a.code.toString() === input.value.trim());
    const row = input.closest('tr');
    if (acc) {
        // نتحقق إنه مش حساب أب (مش ليه أبناء)
        const isParent = accounts.some(child => child.code.toString() !== acc.code.toString() && child.code.toString().startsWith(acc.code.toString()));
        if (isParent) {
            row.querySelector('.name-input').value = '⚠️ حساب أب - غير مسموح';
            row.querySelector('.type-input').value = '';
            input.style.borderColor = '#f64e60';
        } else {
            row.querySelector('.name-input').value = acc.name;
            row.querySelector('.type-input').value = acc.type;
            input.style.borderColor = '';
        }
    } else {
        row.querySelector('.name-input').value = '';
        row.querySelector('.type-input').value = '';
        input.style.borderColor = '';
    }
}

function calcTotals() {
    let d = 0, c = 0;
    document.querySelectorAll('.debit-input').forEach(i => d += parseFloat(i.value) || 0);
    document.querySelectorAll('.credit-input').forEach(i => c += parseFloat(i.value) || 0);
    
    const dEl = document.getElementById('totDebit');
    const cEl = document.getElementById('totCredit');
    const statusEl = document.getElementById('statusIndicator');
    const errorBox = document.getElementById('saveErrorMsg');
    
    if (errorBox) errorBox.style.display = 'none';

    if(dEl && cEl) {
        dEl.innerText = '$' + d.toFixed(2);
        cEl.innerText = '$' + c.toFixed(2);
        // استخدمنا Math.abs عشان نتجنب أخطاء الكسور العشرية
        if(Math.abs(d - c) < 0.01 && d > 0) statusEl.innerHTML = 'Status: <span style="color: #1bc5bd; font-weight: bold;">● Balanced</span>';
        else statusEl.innerHTML = 'Status: <span style="color: #f64e60; font-weight: bold;">● Unbalanced</span>';
    }
}

function saveJournal() {
    try {
        const dStr = document.getElementById('totDebit').innerText.replace('$', '').replace(/,/g, '');
        const cStr = document.getElementById('totCredit').innerText.replace('$', '').replace(/,/g, '');
        const d = parseFloat(dStr) || 0;
        const c = parseFloat(cStr) || 0;
        const errorBox = document.getElementById('saveErrorMsg');

        // لو القيد مش موزون أو بصفر
        if (Math.abs(d - c) > 0.01 || d === 0) {
            if(errorBox) errorBox.style.display = 'block'; 
            else alert("عذراً، القيد غير متوازن (المدين لا يساوي الدائن) أو قيمته صفر!");
            return; 
        }

        if(errorBox) errorBox.style.display = 'none';

        let entries = getData('journalData');
        const accounts = getData('accountsData');
        let lines = [];
        let hasParentAccount = false;
        let parentAccountCode = '';

        document.querySelectorAll('#journalBody tr').forEach(r => {
            const codeInput = r.querySelector('.code-input');
            if(!codeInput) return;
            const code = codeInput.value.trim(); 
            const deb = parseFloat(r.querySelector('.debit-input').value) || 0;
            const cre = parseFloat(r.querySelector('.credit-input').value) || 0;
            if (code && (deb > 0 || cre > 0)) {
                // نتحقق إن الحساب مش أب
                const isParent = accounts.some(child => child.code.toString() !== code && child.code.toString().startsWith(code));
                if (isParent) { hasParentAccount = true; parentAccountCode = code; }
                lines.push({ code: code, debit: deb, credit: cre });
            }
        });

        if (hasParentAccount) {
            return alert(`❌ خطأ: الحساب [${parentAccountCode}] هو حساب أب ولا يمكن التسجيل به مباشرة.\nالرجاء استخدام الحسابات الفرعية فقط.`);
        }

        if(lines.length === 0) return alert("الرجاء إدخال حسابات في القيد!");

        let jDateInput = document.getElementById('jDate');
        let jDescInput = document.getElementById('jDesc');

        entries.push({ 
            date: jDateInput ? jDateInput.value : new Date().toISOString().split('T')[0], 
            desc: jDescInput ? jDescInput.value : 'Journal Entry', 
            total: d, 
            lines: lines 
        });
        
        setData('journalData', entries);
        location.reload();

    } catch (error) {
        alert("حدث خطأ يمنع الحفظ، الرجاء التحقق من المدخلات: " + error.message);
        console.error(error);
    }
}

function renderSavedEntries() {
    const tbody = document.getElementById('savedEntriesBody');
    if (!tbody) return;
    const entries = getData('journalData');
    const accounts = getData('accountsData');
    tbody.innerHTML = '';
    if(entries.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #a2a3b7;">No saved entries found.</td></tr>';
        return;
    }

    entries.forEach((entry, index) => {
        const entryNumber = index + 1;

        // Entry header row
        tbody.innerHTML += `
            <tr style="background:var(--ink);">
                <td colspan="5" style="padding:10px 16px !important; background:var(--ink) !important; border-bottom:2px solid var(--gold-line) !important;">
                    <span style="background:var(--gold);color:#fff;font-weight:700;padding:2px 9px;border-radius:20px;font-size:11px;margin-right:10px;font-family:'DM Mono',monospace;">#${entryNumber}</span>
                    <span style="color:rgba(255,255,255,0.5);font-size:11px;font-family:'DM Mono',monospace;margin-right:14px;"><i class="fas fa-calendar-alt" style="margin-right:4px;"></i>${entry.date || '—'}</span>
                    <span style="color:#fff;font-weight:600;font-size:13px;">${entry.desc || 'Journal Entry'}</span>
                    <button class="btn-delete" style="float:right;margin:0;padding:4px 12px;background:rgba(184,50,50,0.2);color:#fca5a5;border:1px solid rgba(184,50,50,0.3);" onclick="deleteEntry(${index})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;

        // صفوف الحسابات المفصلة
        if(entry.lines && entry.lines.length > 0) {
            entry.lines.forEach(line => {
                const acc = accounts.find(a => a.code.toString() === line.code.toString());
                const accName = acc ? acc.name : line.code;
                const accType = acc ? acc.type : '';
                const deb = parseFloat(line.debit || line.deb) || 0;
                const cre = parseFloat(line.credit || line.cre) || 0;
                const isDebit = deb > 0;
                const indent = isDebit ? '' : 'padding-left: 40px;';

                tbody.innerHTML += `
                    <tr style="background:${isDebit ? 'var(--green-pale)' : 'var(--red-pale)'};">
                        <td style="color:var(--ink-muted);font-size:11px;font-family:'DM Mono',monospace;">${entry.date || '—'}</td>
                        <td style="${indent}">
                            <span style="font-size:10px;font-family:'DM Mono',monospace;color:var(--gold);background:var(--gold-pale);border:1px solid var(--gold-line);padding:2px 6px;border-radius:4px;margin-right:7px;">${line.code}</span>
                            <span style="font-weight:600;color:var(--ink);">${accName}</span>
                            <span style="font-size:10px;background:var(--surface-3);color:var(--ink-muted);padding:2px 7px;border-radius:4px;margin-left:6px;">${accType}</span>
                        </td>
                        <td style="text-align:right;color:var(--green);font-weight:700;font-family:'DM Mono',monospace;">${deb > 0 ? '$'+deb.toFixed(2) : '—'}</td>
                        <td style="text-align:right;color:var(--red);font-weight:700;font-family:'DM Mono',monospace;">${cre > 0 ? '$'+cre.toFixed(2) : '—'}</td>
                        <td></td>
                    </tr>
                `;
            });
        }

        // فاصل بين القيود
        tbody.innerHTML += `<tr><td colspan="5" style="padding: 4px; background: #f8f9fb; border: none;"></td></tr>`;
    });
}

function deleteEntry(index) {
    if(confirm('Are you sure you want to delete this entry?')) {
        let entries = getData('journalData');
        entries.splice(index, 1);
        setData('journalData', entries);
        location.reload();
    }
}

// ==========================================
// 4. المحرك المحاسبي 
// ==========================================
function getBalances() {
    const accounts = getData('accountsData');
    const entries = getData('journalData');
    let balances = {};
    
    accounts.forEach(a => { 
        balances[a.code] = { 
            name: a.name, type: a.type, 
            debit: parseFloat(a.opDebit) || 0, credit: parseFloat(a.opCredit) || 0  
        }; 
    });
    
    entries.forEach(entry => { 
        if(entry.lines) {
            entry.lines.forEach(line => { 
                if (balances[line.code]) { 
                    balances[line.code].debit += parseFloat(line.debit || line.deb) || 0; 
                    balances[line.code].credit += parseFloat(line.credit || line.cre) || 0; 
                } 
            }); 
        }
    });
    return balances;
}

// ==========================================
// تهيئة الصفحة عند التحميل
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    displayAccounts();
    populateDatalist();
    renderSavedEntries();
    const balances = getBalances();

    // ------------------ ميزان المراجعة الممتد (بالشكل الجديد) ------------------
    const trialBody = document.getElementById('trialBody');
    if (trialBody) {
        function renderTrialBalance() {
            const accounts = getData('accountsData');
            const entries = getData('journalData');
            trialBody.innerHTML = "";

            let accStats = {};
            accounts.forEach(a => {
                accStats[a.code] = {
                    name: a.name, code: a.code.toString(), isLeaf: true,
                    begD: parseFloat(a.opDebit) || 0, begC: parseFloat(a.opCredit) || 0,
                    movD: 0, movC: 0
                };
            });

            accounts.forEach(a => {
                if (accounts.some(child => child.code.toString() !== a.code.toString() && child.code.toString().startsWith(a.code.toString()))) {
                    accStats[a.code].isLeaf = false; 
                }
            });

            entries.forEach(entry => {
                if(entry.lines) {
                    entry.lines.forEach(line => {
                        let c = line.code.toString();
                        if(accStats[c]) {
                            accStats[c].movD += parseFloat(line.debit || line.deb) || 0;
                            accStats[c].movC += parseFloat(line.credit || line.cre) || 0;
                        }
                    });
                }
            });

            let sortedCodesDesc = Object.keys(accStats).sort((a, b) => b.length - a.length);
            sortedCodesDesc.forEach(code => {
                let stat = accStats[code];
                let possibleParents = accounts.filter(p => code.startsWith(p.code.toString()) && p.code.toString() !== code);
                if (possibleParents.length > 0) {
                    possibleParents.sort((a, b) => b.code.toString().length - a.code.toString().length);
                    let directParentCode = possibleParents[0].code.toString();
                    if(accStats[directParentCode]) {
                        accStats[directParentCode].begD += stat.begD;
                        accStats[directParentCode].begC += stat.begC;
                        accStats[directParentCode].movD += stat.movD;
                        accStats[directParentCode].movC += stat.movC;
                    }
                }
            });

            Object.values(accStats).forEach(stat => {
                stat.totD = stat.begD + stat.movD;
                stat.totC = stat.begC + stat.movC;
                let net = stat.totD - stat.totC;
                stat.balD = net > 0 ? net : 0;
                stat.balC = net < 0 ? Math.abs(net) : 0;
            });

            let displayCodes = Object.keys(accStats).sort((a, b) => a.localeCompare(b));
            let foot = { bD:0, bC:0, mD:0, mC:0, tD:0, tC:0, baD:0, baC:0 };

            displayCodes.forEach(code => {
                let s = accStats[code];
                if (s.begD === 0 && s.begC === 0 && s.movD === 0 && s.movC === 0) return;

                let nameHTML = '';
                let rowClass = !s.isLeaf ? 'tree-parent' : '';

                if (!s.isLeaf) {
                    nameHTML = `
                        <div style="font-size:13px;font-weight:700;color:var(--ink-soft);padding:3px 0;display:flex;align-items:center;gap:8px;">
                            <i class="fas fa-folder-open" style="color:var(--gold);font-size:12px;"></i>
                            ${s.name}
                            <span style="font-size:10px;color:var(--ink-muted);font-weight:500;background:var(--surface-3);padding:2px 7px;border-radius:4px;">subtotal</span>
                        </div>
                    `;
                } else {
                    let hierarchy = accounts.filter(parent => code.startsWith(parent.code.toString()) && parent.code.toString() !== code);
                    hierarchy.sort((p1, p2) => p1.code.toString().length - p2.code.toString().length);
                    
                    let rootsHTML = hierarchy.map(p => `<span style="color:var(--ink-muted);font-size:11px;">[${p.code}] ${p.name}</span>`).join(
                        ' <i class="fas fa-angle-right" style="font-size:9px;color:var(--border);margin:0 3px;"></i> '
                    );
                    if (rootsHTML) rootsHTML += ' <i class="fas fa-angle-right" style="font-size:9px;color:var(--border);margin:0 3px;"></i> ';
                    
                    nameHTML = `
                        <div style="font-size:11px;color:var(--ink-muted);margin-bottom:5px;display:flex;align-items:center;flex-wrap:wrap;gap:3px;">
                            ${rootsHTML}
                        </div>
                        <div style="font-size:13px;font-weight:700;color:var(--ink);background:var(--gold-pale);padding:6px 10px;border-radius:6px;border-left:3px solid var(--gold);display:inline-flex;align-items:center;gap:7px;">
                            <i class="fas fa-file-lines" style="color:var(--gold);font-size:11px;"></i> ${s.name}
                        </div>
                        <div style="margin-top:6px;">
                            <button class="btn-trace" onclick="showLedger('${code}')"><i class="fas fa-list-ul"></i> Statement</button>
                        </div>
                    `;
                }

                let bD_HTML = s.isLeaf ? `<input type="number" class="editable-input" style="color:#1bc5bd" value="${s.begD.toFixed(2)}" onchange="updateBeginningBalance('${code}', 'opDebit', this.value)">` : `<span style="color:#1bc5bd">${s.begD.toFixed(2)}</span>`;
                let bC_HTML = s.isLeaf ? `<input type="number" class="editable-input" style="color:#f64e60" value="${s.begC.toFixed(2)}" onchange="updateBeginningBalance('${code}', 'opCredit', this.value)">` : `<span style="color:#f64e60">${s.begC.toFixed(2)}</span>`;

                trialBody.innerHTML += `
                    <tr class="${rowClass}">
                        <td style="vertical-align: middle;"><span class="badge-code">${code}</span></td>
                        <td style="vertical-align: middle;">${nameHTML}</td>
                        <td style="background: #f0fdf4; vertical-align: middle;" class="table-amount">${bD_HTML}</td>
                        <td style="background: #fef2f2; vertical-align: middle;" class="table-amount">${bC_HTML}</td>
                        <td class="table-amount" style="color:#1bc5bd; vertical-align: middle;">${s.movD > 0 ? s.movD.toFixed(2) : '-'}</td>
                        <td class="table-amount" style="color:#f64e60; vertical-align: middle;">${s.movC > 0 ? s.movC.toFixed(2) : '-'}</td>
                        <td class="table-amount" style="color:#1bc5bd; vertical-align: middle;">${s.totD.toFixed(2)}</td>
                        <td class="table-amount" style="color:#f64e60; vertical-align: middle;">${s.totC.toFixed(2)}</td>
                        <td class="table-amount" style="color:#1bc5bd; font-weight:900; vertical-align: middle;">${s.balD > 0 ? s.balD.toFixed(2) : '-'}</td>
                        <td class="table-amount" style="color:#f64e60; font-weight:900; vertical-align: middle;">${s.balC > 0 ? s.balC.toFixed(2) : '-'}</td>
                    </tr>
                `;

                let hasParent = accounts.some(p => code.startsWith(p.code.toString()) && p.code.toString() !== code);
                if (!hasParent) {
                    foot.bD += s.begD; foot.bC += s.begC;
                    foot.mD += s.movD; foot.mC += s.movC;
                    foot.tD += s.totD; foot.tC += s.totC;
                    foot.baD += s.balD; foot.baC += s.balC;
                }
            });

            if(trialBody.innerHTML === "") trialBody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 30px; color:#a2a3b7; font-weight:bold;">لا توجد حسابات نشطة. قم بتسجيل قيود أو أرصدة لتظهر هنا.</td></tr>`;

            document.getElementById('f-begD').innerText = '$' + foot.bD.toFixed(2); document.getElementById('f-begC').innerText = '$' + foot.bC.toFixed(2);
            document.getElementById('f-movD').innerText = '$' + foot.mD.toFixed(2); document.getElementById('f-movC').innerText = '$' + foot.mC.toFixed(2);
            document.getElementById('f-totD').innerText = '$' + foot.tD.toFixed(2); document.getElementById('f-totC').innerText = '$' + foot.tC.toFixed(2);
            document.getElementById('f-balD').innerText = '$' + foot.baD.toFixed(2); document.getElementById('f-balC').innerText = '$' + foot.baC.toFixed(2);
        }

        renderTrialBalance();

        window.updateBeginningBalance = function(code, field, value) {
            let accounts = getData('accountsData');
            let index = accounts.findIndex(a => a.code.toString() === code.toString());
            if (index !== -1) {
                accounts[index][field] = parseFloat(value) || 0;
                setData('accountsData', accounts);
                renderTrialBalance(); 
            }
        };
    }

    // ------------------ قائمة الدخل ------------------
    // الإصلاح: Revenue و Expense تظهر في قائمة الدخل بناءً على نوع الحساب نفسه فقط،
    // بغض النظر عن نوع الحسابات الأخرى في نفس المعاملة.
    if (document.getElementById('incRev')) {
        let r = 0, e = 0;
        document.getElementById('incRev').innerHTML = ""; document.getElementById('incExp').innerHTML = "";
        for (let code in balances) {
            const b = balances[code];
            // Revenue: يظهر إذا كان نوعه REVENUE ولديه أي رصيد (credit أو debit)
            if (b.type === 'REVENUE') {
                const net = b.credit - b.debit;
                // نعرضه حتى لو الرصيد الصافي سالب (تعديلات) - الأهم وجود حركة
                if (b.credit !== 0 || b.debit !== 0) {
                    let val = net; // الرصيد الصافي للإيراد (credit - debit)
                    document.getElementById('incRev').innerHTML += `<div class="report-row"><span><span style="font-size:10px;font-family:'DM Mono',monospace;color:var(--gold);background:var(--gold-pale);border:1px solid var(--gold-line);padding:1px 6px;border-radius:4px;margin-right:7px;">${code}</span>${b.name}</span><span>$${val.toFixed(2)}</span></div>`;
                    r += val;
                }
            }
            // Expense: يظهر إذا كان نوعه EXPENSE ولديه أي رصيد
            if (b.type === 'EXPENSE') {
                const net = b.debit - b.credit;
                if (b.credit !== 0 || b.debit !== 0) {
                    let val = net; // الرصيد الصافي للمصروف (debit - credit)
                    document.getElementById('incExp').innerHTML += `<div class="report-row"><span><span style="font-size:10px;font-family:'DM Mono',monospace;color:var(--gold);background:var(--gold-pale);border:1px solid var(--gold-line);padding:1px 6px;border-radius:4px;margin-right:7px;">${code}</span>${b.name}</span><span>$${val.toFixed(2)}</span></div>`;
                    e += val;
                }
            }
        }
        document.getElementById('totRev').innerText = '$' + r.toFixed(2); document.getElementById('totExp').innerText = '$' + e.toFixed(2);
        const net = r - e; document.getElementById('netInc').innerText = '$' + net.toFixed(2);
        document.getElementById('netInc').style.color = net >= 0 ? '#1bc5bd' : '#f64e60';
        localStorage.setItem('tempNet', net);
    }

    // ------------------ Balance Sheet ------------------
    if (document.getElementById('bsAssets')) {
        let aTotal = 0, leTotal = 0;
        document.getElementById('bsAssets').innerHTML = ""; 
        document.getElementById('bsLiab').innerHTML = ""; 
        document.getElementById('bsEq').innerHTML = "";
        
        for (let code in balances) {
            const b = balances[code]; 
            const net = b.debit - b.credit;
            if (b.type === 'ASSET' && net !== 0) { 
                document.getElementById('bsAssets').innerHTML += `<div class="report-row"><span><span style="font-size:10px;font-family:'DM Mono',monospace;color:var(--gold);background:var(--gold-pale);border:1px solid var(--gold-line);padding:1px 6px;border-radius:4px;margin-right:7px;">${code}</span>${b.name}</span><span>$${net.toFixed(2)}</span></div>`; 
                aTotal += net; 
            } else if ((b.type === 'LIABILITY' || b.type === 'EQUITY') && net !== 0) { 
                // Liabilities و Equity في نفس الخانة لأنهم نفس التايب في النظام
                document.getElementById('bsLiab').innerHTML += `<div class="report-row"><span><span style="font-size:10px;font-family:'DM Mono',monospace;color:var(--gold);background:var(--gold-pale);border:1px solid var(--gold-line);padding:1px 6px;border-radius:4px;margin-right:7px;">${code}</span>${b.name}</span><span>$${Math.abs(net).toFixed(2)}</span></div>`; 
                leTotal += Math.abs(net); 
            }
        }

        const isBalanced = Math.abs(aTotal - leTotal) < 0.01;

        if (document.getElementById('totAst'))        document.getElementById('totAst').innerText        = '$' + aTotal.toFixed(2);
        if (document.getElementById('totLiab'))       document.getElementById('totLiab').innerText       = '$' + leTotal.toFixed(2);
        if (document.getElementById('totEq'))         document.getElementById('totEq').innerText         = '$' + leTotal.toFixed(2);
        if (document.getElementById('totAstBottom'))  document.getElementById('totAstBottom').innerText  = '$' + aTotal.toFixed(2);
        if (document.getElementById('totLiabBottom')) document.getElementById('totLiabBottom').innerText = '$' + leTotal.toFixed(2);
        if (document.getElementById('totEqBottom'))   document.getElementById('totEqBottom').innerText   = '$' + leTotal.toFixed(2);
        if (document.getElementById('totLiabEq'))     document.getElementById('totLiabEq').innerText     = '$' + leTotal.toFixed(2);

        const badge  = document.getElementById('bsStatusBadge');
        const text   = document.getElementById('bsStatusText');
        const eqCheck = document.getElementById('bsEqCheck');
        if (badge && text) {
            badge.className = 'bs-status-badge ' + (isBalanced ? 'bs-status-balanced' : 'bs-status-unbalanced');
            badge.querySelector('i').className = isBalanced ? 'fas fa-circle-check' : 'fas fa-circle-xmark';
            text.innerText = isBalanced ? 'Balanced' : 'Unbalanced';
        }
        if (eqCheck) {
            eqCheck.innerText = isBalanced 
                ? `= Liabilities & Equity ($${leTotal.toFixed(2)})`
                : `≠ Liabilities & Equity ($${leTotal.toFixed(2)})`;
            eqCheck.style.color = isBalanced ? 'var(--green)' : 'var(--red)';
        }
    }
});

// ==========================================
// 5. Account Ledger Drill-down
// ==========================================

// Show History - used from Accounts page (opens its own modal)
function showAccountHistory(code) {
    const accounts = getData('accountsData');
    const entries  = getData('journalData');
    const acc = accounts.find(a => a.code.toString() === code.toString());
    if (!acc) return;

    const isDebit = acc.type === 'ASSET' || acc.type === 'EXPENSE';
    let runningBalance = (parseFloat(acc.opDebit) || 0) - (parseFloat(acc.opCredit) || 0);
    if (!isDebit) runningBalance = -runningBalance;

    let rowsHTML = `<tr style="background:var(--surface-2);">
        <td style="color:var(--ink-muted);font-size:11px;font-family:'DM Mono',monospace;">Opening</td>
        <td style="font-weight:600;color:var(--ink);">Beginning Balance</td>
        <td style="text-align:right;color:var(--green);font-family:'DM Mono',monospace;">$${(parseFloat(acc.opDebit)||0).toFixed(2)}</td>
        <td style="text-align:right;color:var(--red);font-family:'DM Mono',monospace;">$${(parseFloat(acc.opCredit)||0).toFixed(2)}</td>
        <td style="text-align:right;font-weight:700;background:var(--gold-pale);color:var(--gold);font-family:'DM Mono',monospace;">$${runningBalance.toFixed(2)}</td>
    </tr>`;

    let txCount = 0;
    entries.forEach(entry => {
        let eD = 0, eC = 0, found = false;
        (entry.lines || []).forEach(l => {
            if (l.code.toString() === code) {
                eD += parseFloat(l.debit  || l.deb) || 0;
                eC += parseFloat(l.credit || l.cre) || 0;
                found = true;
            }
        });
        if (found) {
            txCount++;
            runningBalance += isDebit ? (eD - eC) : (eC - eD);
            rowsHTML += `<tr>
                <td style="font-size:11px;font-family:'DM Mono',monospace;color:var(--ink-muted);">${entry.date || '—'}</td>
                <td style="color:var(--ink-soft);">${entry.desc || 'Journal Entry'}</td>
                <td style="text-align:right;color:var(--green);font-family:'DM Mono',monospace;">${eD > 0 ? '$'+eD.toFixed(2) : '—'}</td>
                <td style="text-align:right;color:var(--red);font-family:'DM Mono',monospace;">${eC > 0 ? '$'+eC.toFixed(2) : '—'}</td>
                <td style="text-align:right;font-weight:700;font-family:'DM Mono',monospace;color:var(--ink);">$${runningBalance.toFixed(2)}</td>
            </tr>`;
        }
    });

    if (txCount === 0 && (parseFloat(acc.opDebit)||0) === 0 && (parseFloat(acc.opCredit)||0) === 0) {
        rowsHTML = `<tr><td colspan="5" style="text-align:center;padding:32px;color:var(--ink-muted);">لا توجد معاملات مسجلة لهذا الحساب بعد.</td></tr>`;
    }

    // Inject into existing ledgerModal or create a history-specific modal
    let modal = document.getElementById('historyModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'historyModal';
        modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(15,15,35,0.65);z-index:9999;align-items:center;justify-content:center;padding:20px;';
        document.body.appendChild(modal);
        modal.addEventListener('click', function(e){ if(e.target===modal) modal.style.display='none'; });
    }

    modal.innerHTML = `
        <div style="background:var(--surface);border-radius:var(--radius-lg);padding:32px;max-width:820px;width:100%;max-height:85vh;overflow-y:auto;box-shadow:var(--shadow-lg);border:1px solid var(--border);">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px;">
                <div>
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                        <span style="background:var(--gold-pale);color:var(--gold);border:1px solid var(--gold-line);padding:3px 10px;border-radius:5px;font-size:13px;font-weight:700;font-family:'DM Mono',monospace;">${acc.code}</span>
                        <span style="font-size:18px;font-weight:700;color:var(--ink);">${acc.name}</span>
                        <span style="font-size:10px;padding:3px 8px;border-radius:4px;background:var(--surface-3);color:var(--ink-muted);">${acc.type}</span>
                    </div>
                    <h2 style="font-family:'DM Serif Display',serif;font-size:22px;font-weight:400;color:var(--ink);margin:0;"><i class="fas fa-clock-rotate-left" style="color:var(--gold);margin-right:8px;font-size:16px;"></i>Transaction History</h2>
                </div>
                <button onclick="document.getElementById('historyModal').style.display='none'" style="background:var(--surface-3);border:1px solid var(--border);border-radius:8px;width:36px;height:36px;cursor:pointer;color:var(--ink-muted);font-size:16px;display:flex;align-items:center;justify-content:center;"><i class="fas fa-times"></i></button>
            </div>
            <div style="overflow-x:auto;">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:14%;text-align:left;">Date</th>
                            <th style="text-align:left;">Description</th>
                            <th style="width:16%;text-align:right;color:var(--green) !important;">Debit</th>
                            <th style="width:16%;text-align:right;color:var(--red) !important;">Credit</th>
                            <th style="width:18%;text-align:right;">Balance</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHTML}</tbody>
                </table>
            </div>
        </div>`;
    modal.style.display = 'flex';
}

function showLedger(code) {
    const accounts = getData('accountsData');
    const entries  = getData('journalData');
    const acc = accounts.find(a => a.code.toString() === code.toString());
    if (!acc) return;

    // Build / reuse modal
    let modal = document.getElementById('ledgerModal');
    if (!modal) return;

    const hierarchy = accounts
        .filter(a => code.startsWith(a.code.toString()) && a.code.toString() !== code)
        .sort((a, b) => a.code.toString().length - b.code.toString().length);

    const breadcrumb = hierarchy.length === 0
        ? '<span style="color:var(--ink-muted);font-size:12px;">Root Account</span>'
        : hierarchy.map(p => `<span style="color:var(--ink-muted);font-size:12px;">[${p.code}] ${p.name}</span>`).join(
            ' <i class="fas fa-chevron-right" style="font-size:9px;color:var(--border);margin:0 4px;"></i> '
          ) + ` <i class="fas fa-chevron-right" style="font-size:9px;color:var(--border);margin:0 4px;"></i>`;

    let rowsHTML = '';
    let runningBalance = 0;
    const opD = parseFloat(acc.opDebit)  || 0;
    const opC = parseFloat(acc.opCredit) || 0;
    const isDebit = acc.type === 'ASSET' || acc.type === 'EXPENSE';
    runningBalance = isDebit ? (opD - opC) : (opC - opD);

    rowsHTML += `<tr style="background:var(--surface-2);">
        <td style="color:var(--ink-muted);font-size:11px;font-family:'DM Mono',monospace;">Opening</td>
        <td style="font-weight:600;color:var(--ink);">Beginning Balance</td>
        <td style="text-align:right;color:var(--green);font-family:'DM Mono',monospace;">$${opD.toFixed(2)}</td>
        <td style="text-align:right;color:var(--red);font-family:'DM Mono',monospace;">$${opC.toFixed(2)}</td>
        <td style="text-align:right;font-weight:700;background:var(--gold-pale);color:var(--gold);font-family:'DM Mono',monospace;">$${runningBalance.toFixed(2)}</td>
    </tr>`;

    entries.forEach(entry => {
        let eD = 0, eC = 0, found = false;
        entry.lines.forEach(l => {
            if (l.code.toString() === code) {
                eD += parseFloat(l.debit  || l.deb) || 0;
                eC += parseFloat(l.credit || l.cre) || 0;
                found = true;
            }
        });
        if (found) {
            runningBalance += isDebit ? (eD - eC) : (eC - eD);
            rowsHTML += `<tr>
                <td style="font-size:11px;font-family:'DM Mono',monospace;color:var(--ink-muted);">${entry.date || '—'}</td>
                <td style="color:var(--ink-soft);">${entry.desc || 'Journal Entry'}</td>
                <td style="text-align:right;color:var(--green);font-family:'DM Mono',monospace;">${eD > 0 ? '$'+eD.toFixed(2) : '—'}</td>
                <td style="text-align:right;color:var(--red);font-family:'DM Mono',monospace;">${eC > 0 ? '$'+eC.toFixed(2) : '—'}</td>
                <td style="text-align:right;font-weight:700;font-family:'DM Mono',monospace;color:var(--ink);">$${runningBalance.toFixed(2)}</td>
            </tr>`;
        }
    });

    modal.innerHTML = `
        <div class="modal-content">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;">
                <div>
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                        ${breadcrumb}
                        <span style="background:var(--gold-pale);color:var(--gold);border:1px solid var(--gold-line);padding:3px 10px;border-radius:5px;font-size:12px;font-weight:700;font-family:'DM Mono',monospace;">[${acc.code}] ${acc.name}</span>
                    </div>
                    <h2 id="modalAccName" style="font-family:'DM Serif Display',serif;font-size:26px;font-weight:400;color:var(--ink);margin:0;">Account Statement</h2>
                </div>
                <button class="close-btn" onclick="closeModal()"><i class="fas fa-times"></i></button>
            </div>
            <div style="overflow-x:auto;">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:14%;text-align:left;">Date</th>
                            <th style="text-align:left;">Description</th>
                            <th style="width:16%;text-align:right;color:var(--green) !important;">Debit</th>
                            <th style="width:16%;text-align:right;color:var(--red) !important;">Credit</th>
                            <th style="width:18%;text-align:right;">Balance</th>
                        </tr>
                    </thead>
                    <tbody id="ledgerBody">${rowsHTML}</tbody>
                </table>
            </div>
        </div>`;

    modal.style.display = 'flex';
}

// ==========================================
// 6. Modal close handlers
// ==========================================
window.closeModal = function() {
    const modal = document.getElementById('ledgerModal');
    if (modal) modal.style.display = 'none';
};

window.addEventListener('click', function(e) {
    const modal = document.getElementById('ledgerModal');
    if (e.target === modal) modal.style.display = 'none';
});