(() => {
  const cards = Array.from(document.querySelectorAll(".product-card"));
  const cartElement = document.getElementById("cart-items");
  const toast = document.getElementById("toast");
  const search = document.getElementById("product-search");
  const barcodeEntry = document.getElementById("barcode-entry");
  const chips = document.getElementById("category-chips");
  const cart = new Map();
  const savedCart = window.sessionStorage.getItem("cashier-cart");
  if (savedCart) {
    try {
      const parsedCart = JSON.parse(savedCart);
      if (Array.isArray(parsedCart)) {
        parsedCart.forEach((item) => {
          if (item && item.id && item.quantity > 0) cart.set(item.id, item);
        });
      }
    } catch (_error) {}
  }
  let activeCategory = "all";
  let toastTimer;

  const formatMoney = (amount) => amount.toLocaleString("ar-IQ", {
    maximumFractionDigits: 0
  });
  const formatNumber = (number) => number.toLocaleString("ar-SA");
  const formatSaleDateTime = (value) => {
    const raw = String(value || "").trim();
    const parts = raw.split(/[T ]/);
    return {
      date: parts[0] || "",
      time: (parts[1] || "").slice(0, 5)
    };
  };
  const normalizeSalePayment = (sale) => {
    const debtIqd = Number(sale.debt_iqd || 0);
    if (sale.payment_method !== "debt" || debtIqd <= 0) {
      return {
        ...sale,
        payment_method: "cash",
        customer_name: "",
        customer_phone: "",
        debt_iqd: 0
      };
    }
    return sale;
  };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[character]));

  function showToast(message, isError = false) {
    toast.textContent = message;
    toast.classList.toggle("error-toast", isError);
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3000);
  }

  function renderCart() {
    window.sessionStorage.setItem(
      "cashier-cart",
      JSON.stringify(Array.from(cart, ([id, item]) => ({ id, ...item })))
    );
    if (!cartElement) return;
    cartElement.replaceChildren();
    if (cart.size === 0) {
      const empty = document.createElement("div");
      empty.className = "cart-empty";
      empty.innerHTML = "<span>🛍</span><strong>الفاتورة فارغة</strong><p>اختر الأصناف من القائمة لإضافتها هنا</p>";
      cartElement.append(empty);
    } else {
      cart.forEach((item, id) => {
        const row = document.createElement("div");
        row.className = "cart-row";
        const product = document.createElement("div");
        product.className = "cart-product";
        const name = document.createElement("strong");
        name.textContent = item.name;
        const category = document.createElement("small");
        category.textContent = `${item.category} · ${item.barcode}`;
        product.append(name, category);

        const quantity = document.createElement("div");
        quantity.className = "quantity-control";
        const minus = document.createElement("button");
        minus.type = "button";
        minus.textContent = "−";
        minus.setAttribute("aria-label", `تقليل كمية ${item.name}`);
        minus.addEventListener("click", () => changeQuantity(id, -1));
        const count = document.createElement("span");
        count.textContent = formatNumber(item.quantity);
        const plus = document.createElement("button");
        plus.type = "button";
        plus.textContent = "+";
        plus.setAttribute("aria-label", `زيادة كمية ${item.name}`);
        plus.addEventListener("click", () => changeQuantity(id, 1));
        quantity.append(minus, count, plus);

        const price = document.createElement("strong");
        price.className = "cart-line-price";
        price.textContent = `${formatMoney(item.price * item.quantity)} د.ع`;
        row.append(product, quantity, price);
        cartElement.append(row);
      });
    }

    let count = 0;
    let total = 0;
    cart.forEach((item) => {
      count += item.quantity;
      total += item.price * item.quantity;
    });
    document.getElementById("cart-count").textContent = formatNumber(count);
    document.getElementById("total").textContent = formatMoney(total);
    updateDebtRemaining(total);
  }

  const debtFields = document.getElementById("debt-fields");
  const paidInput = document.getElementById("paid-iqd");
  const debtRemaining = document.getElementById("debt-remaining");
  function getCartTotal() {
    let total = 0;
    cart.forEach((item) => { total += item.price * item.quantity; });
    return total;
  }
  function updateDebtRemaining(total = getCartTotal()) {
    if (!debtRemaining || !paidInput) return;
    const paid = Math.max(0, Number.parseInt(paidInput.value, 10) || 0);
    const remaining = Math.max(0, total - paid);
    debtRemaining.textContent = formatMoney(remaining);
  }
  document.querySelectorAll('input[name="payment-method"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      const isDebt = radio.checked && radio.value === "debt";
      if (debtFields) debtFields.hidden = !isDebt;
      if (isDebt) document.getElementById("customer-name").focus();
      updateDebtRemaining();
    });
  });
  if (paidInput) paidInput.addEventListener("input", () => updateDebtRemaining());

  function addProduct(card) {
    const id = Number(card.dataset.id);
    const stock = Number(card.dataset.stock);
    const item = cart.get(id);
    if (stock === 0) {
      showToast(`نفد مخزون «${card.dataset.name}».`, true);
      return false;
    }
    if (item && item.quantity >= stock) {
      showToast(`الكمية المتاحة من «${card.dataset.name}» هي ${formatNumber(stock)} فقط.`, true);
      return false;
    }
    if (item) item.quantity += 1;
    else cart.set(id, {
      name: card.dataset.name,
      category: card.dataset.category,
      barcode: card.dataset.barcode,
      price: Number(card.dataset.price),
      stock,
      quantity: 1
    });
    renderCart();
    showToast(`أُضيف ${card.dataset.name} إلى الفاتورة`);
    return true;
  }

  function changeQuantity(id, amount) {
    const item = cart.get(id);
    if (!item) return;
    const next = item.quantity + amount;
    if (next > item.stock) {
      showToast(`الكمية المتاحة من «${item.name}» هي ${formatNumber(item.stock)} فقط.`, true);
      return;
    }
    if (next <= 0) cart.delete(id);
    else item.quantity = next;
    renderCart();
  }

  cards.forEach((card) => {
    card.addEventListener("click", () => addProduct(card));
  });

  function filterProducts() {
    const query = search.value.trim().toLocaleLowerCase();
    cards.forEach((card) => {
      const matchesQuery = `${card.dataset.name} ${card.dataset.category} ${card.dataset.barcode}`.toLocaleLowerCase().includes(query);
      const matchesCategory = activeCategory === "all" || card.dataset.category === activeCategory;
      card.hidden = !(matchesQuery && matchesCategory);
    });
  }
  if (search) search.addEventListener("input", filterProducts);

  const barcodeScanForm = document.getElementById("barcode-scan-form");
  if (barcodeScanForm) barcodeScanForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const barcode = barcodeEntry.value.trim();
    if (!barcode) {
      barcodeEntry.focus();
      return;
    }
    const product = cards.find((card) => card.dataset.barcode === barcode);
    if (!product) {
      showToast("لم يُعثر على منتج بهذا الباركود. تحقق من الرمز أو أضف المنتج أولاً.", true);
      barcodeEntry.select();
      return;
    }
    if (addProduct(product)) {
      barcodeEntry.value = "";
      barcodeEntry.focus();
    }
  });

  const categories = [...new Set(cards.map((card) => card.dataset.category))];
  if (chips) categories.forEach((category) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "category-chip";
    chip.dataset.category = category;
    chip.textContent = category;
    chip.addEventListener("click", () => {
      activeCategory = category;
      chips.querySelectorAll(".category-chip").forEach((button) => {
        button.classList.toggle("selected", button.dataset.category === category);
      });
      filterProducts();
    });
    chips.append(chip);
  });
  const allChip = chips && chips.querySelector('[data-category="all"]');
  if (allChip) allChip.addEventListener("click", () => {
    activeCategory = "all";
    chips.querySelectorAll(".category-chip").forEach((button) => {
      button.classList.toggle("selected", button.dataset.category === "all");
    });
    filterProducts();
  });

  const clearCart = document.getElementById("clear-cart");
  if (clearCart) clearCart.addEventListener("click", () => {
    cart.clear();
    renderCart();
  });

  const completeSale = document.getElementById("complete-sale");
  if (completeSale) completeSale.addEventListener("click", async (event) => {
    if (cart.size === 0) {
      showToast("أضف صنفاً واحداً على الأقل إلى الفاتورة.", true);
      return;
    }
    const paymentMethod = document.querySelector('input[name="payment-method"]:checked')?.value || "cash";
    const customerName = document.getElementById("customer-name")?.value.trim() || "";
    const customerPhone = document.getElementById("customer-phone")?.value.trim() || "";
    const paidIqd = paymentMethod === "debt"
      ? (Number.parseInt(document.getElementById("paid-iqd")?.value, 10) || 0)
      : getCartTotal();
    if (paymentMethod === "debt" && !customerName) {
      showToast("أدخل اسم العميل للبيع بالدين.", true);
      document.getElementById("customer-name").focus();
      return;
    }
    if (paymentMethod === "debt" && paidIqd > getCartTotal()) {
      showToast("المبلغ المدفوع أكبر من إجمالي الفاتورة.", true);
      return;
    }
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const response = await fetch("/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: Array.from(cart, ([id, item]) => ({ id, quantity: item.quantity })),
          payment_method: paymentMethod,
          customer_name: customerName,
          customer_phone: customerPhone,
          paid_iqd: paidIqd
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر إتمام البيع.");
      window.sessionStorage.removeItem("cashier-cart");
      showToast(result.message);
      window.setTimeout(() => window.location.reload(), 850);
    } catch (error) {
      showToast(error.message || "تعذر الاتصال بالخادم. حاول مرة أخرى.", true);
      button.disabled = false;
    }
  });

  const salesSearch = document.getElementById("sales-search");
  const salesDate = document.getElementById("sales-date");
  const clearSalesFilter = document.getElementById("clear-sales-filter");
  const salesList = document.querySelector(".sales-list");
  let salesFilterTimer;

  function openSalePrint(saleId) {
    const printWindow = window.open(`/sales/${saleId}/print`, "_blank", "width=800,height=700");
    if (printWindow) printWindow.opener = null;
  }

  document.querySelectorAll(".print-sale-button").forEach((button) => {
    button.addEventListener("click", () => openSalePrint(button.dataset.saleId));
  });

  async function filterSales() {
    if (!salesList) return;
    const params = new URLSearchParams();
    if (salesSearch && salesSearch.value.trim()) params.set("q", salesSearch.value.trim());
    if (salesDate && salesDate.value) params.set("date", salesDate.value);
    try {
      const response = await fetch(`/sales/search?${params.toString()}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر البحث عن الفواتير.");
      salesList.replaceChildren();
      if (result.sales.length === 0) {
        const empty = document.createElement(salesList.tagName === "TBODY" ? "tr" : "div");
        empty.className = "sales-empty";
        if (empty.tagName === "TR") empty.innerHTML = '<td colspan="6">لا توجد فواتير مطابقة — غيّر نص البحث أو التاريخ</td>';
        else empty.innerHTML = "<span>⌕</span><p>لا توجد فواتير مطابقة</p><small>غيّر نص البحث أو التاريخ</small>";
        salesList.append(empty);
        return;
      }
      result.sales.forEach((sale) => {
        sale = normalizeSalePayment(sale);
        const row = document.createElement(salesList.tagName === "TBODY" ? "tr" : "div");
        row.className = "sale-row";
        if (row.tagName === "TR") {
          const customer = sale.payment_method === "debt"
            ? `<strong>${escapeHtml(sale.customer_name)}</strong><br><small>${formatMoney(sale.debt_iqd)} د.ع متبقي</small>`
            : "—";
          const saleDateTime = formatSaleDateTime(sale.created_at);
          row.innerHTML = `<td><strong>فاتورة #${sale.id}</strong></td><td class="sale-datetime"><time><span class="sale-date-part">${escapeHtml(saleDateTime.date)}</span><span class="sale-time-part">${escapeHtml(saleDateTime.time)}</span></time></td><td><strong class="sale-total">${formatMoney(sale.total_iqd)} د.ع</strong></td><td>${sale.payment_method === "debt" ? "دين" : "نقدي"}</td><td class="sale-customer">${customer}</td><td class="sale-action"><button class="print-sale-button" type="button" data-sale-id="${sale.id}">طباعة الفاتورة</button></td>`;
          row.querySelector(".print-sale-button").addEventListener("click", () => openSalePrint(sale.id));
        } else {
          const receipt = document.createElement("span");
          receipt.className = "sale-receipt";
          receipt.textContent = "▤";
          const details = document.createElement("div");
          details.className = "sale-details";
          const title = document.createElement("strong");
          title.textContent = `فاتورة #${sale.id}`;
          const date = document.createElement("small");
          date.textContent = sale.created_at;
          details.append(title, date);
          const total = document.createElement("strong");
          total.className = "sale-total";
          total.textContent = `${formatMoney(sale.total_iqd)} د.ع`;
          const printButton = document.createElement("button");
          printButton.type = "button";
          printButton.className = "print-sale-button";
          printButton.textContent = "طباعة";
          printButton.addEventListener("click", () => openSalePrint(sale.id));
          row.append(receipt, details, total, printButton);
        }
        salesList.append(row);
      });
    } catch (error) {
      showToast(error.message || "تعذر البحث عن الفواتير.", true);
    }
  }

  if (salesSearch) {
    salesSearch.addEventListener("input", () => {
      window.clearTimeout(salesFilterTimer);
      salesFilterTimer = window.setTimeout(filterSales, 250);
    });
  }
  if (salesDate) salesDate.addEventListener("change", filterSales);
  if (clearSalesFilter) clearSalesFilter.addEventListener("click", () => {
    if (salesSearch) salesSearch.value = "";
    if (salesDate) salesDate.value = "";
    filterSales();
  });

  const form = document.getElementById("product-form");
  if (form) {
  const formHeading = document.getElementById("form-heading");
  const saveButton = document.getElementById("save-product");
  const cancelButton = document.getElementById("cancel-edit");
  const formFields = {
    name: document.getElementById("form-name"),
    barcode: document.getElementById("form-barcode"),
    category: document.getElementById("form-category"),
    price: document.getElementById("form-price"),
    stock: document.getElementById("form-stock")
  };
  const addAction = form.action;

  function resetProductForm() {
    form.action = addAction;
    form.reset();
    formHeading.textContent = "إضافة صنف جديد";
    saveButton.innerHTML = "＋ &nbsp;إضافة الصنف";
    cancelButton.hidden = true;
  }
  document.querySelectorAll(".edit-product").forEach((button) => {
    button.addEventListener("click", () => {
      form.action = `/products/${button.dataset.id}`;
      Object.keys(formFields).forEach((key) => {
        formFields[key].value = button.dataset[key];
      });
      formHeading.textContent = `تعديل الصنف: ${button.dataset.name}`;
      saveButton.textContent = "حفظ التعديلات";
      cancelButton.hidden = false;
      document.getElementById("inventory").scrollIntoView({ behavior: "smooth" });
      formFields.name.focus({ preventScroll: true });
    });
  });
  cancelButton.addEventListener("click", resetProductForm);
  }

  renderCart();
  if (barcodeEntry) barcodeEntry.focus({ preventScroll: true });
})();
