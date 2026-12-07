from django.contrib import admin, messages
from unfold.admin import ModelAdmin, TabularInline
from unfold.decorators import display

from .models import Attempt, AttemptItem, Pool, Problem, Question, Status, Topic


@admin.register(Topic)
class TopicAdmin(ModelAdmin):
    # Topshiriq sozlamalarida mavzu kaliti matn sifatida saqlanadi — o'zgartirilsa testlar ochilmay qolardi
    def get_readonly_fields(self, request, obj=None):
        return ["key"] if obj else []

    list_display = ["order", "key", "title_uz", "title_ru", "simulation"]
    list_display_links = ["key"]
    list_editable = ["order"]


class _BankAdmin(ModelAdmin):
    # Statistika va import kaliti tizim tomonidan to'ldiriladi — qo'lda o'zgartirilmaydi
    readonly_fields = ["stats_total", "stats_correct", "source_key"]
    list_filter = ["status", "pool", "topic"]
    search_fields = ["text_uz", "text_ru"]
    raw_id_fields = ["author"]
    actions = ["approve", "archive", "to_control", "to_practice"]

    @admin.action(description="Tasdiqlash")
    def approve(self, request, queryset):
        queryset.update(status=Status.APPROVED)

    @admin.action(description="Arxivlash")
    def archive(self, request, queryset):
        queryset.update(status=Status.ARCHIVED)

    @admin.action(description="Nazorat (yopiq) bankiga o'tkazish")
    def to_control(self, request, queryset):
        imported = queryset.exclude(source_key="").count()
        queryset.update(pool=Pool.NAZORAT)
        if imported:
            self.message_user(request, f"{imported} ta yozuv testlar/bank.js dan olingan — u faylda javoblari bilan "
                              "ochiq turibdi. Nazoratda ishlatish uchun uni bank.js dan ham olib tashlang.",
                              level=messages.WARNING)

    @admin.action(description="Mashq (ochiq) bankiga o'tkazish — saytda javoblari bilan ko'rinadi")
    def to_practice(self, request, queryset):
        queryset.update(pool=Pool.MASHQ)

    @display(description="bank", ordering="pool", label={"mashq": "info", "nazorat": "success"})
    def pool_label(self, obj):
        return obj.pool, "Mashq" if obj.pool == Pool.MASHQ else "Nazorat"

    @display(description="holat", ordering="status",
             label={"draft": "warning", "approved": "success", "archived": "info"})
    def status_label(self, obj):
        return obj.status, obj.get_status_display()

    @admin.display(description="to'g'ri %")
    def accuracy(self, obj):
        return f"{obj.stats_correct / obj.stats_total * 100:.0f}%" if obj.stats_total else "—"


@admin.register(Question)
class QuestionAdmin(_BankAdmin):
    list_display = ["id", "topic", "level", "short", "pool_label", "status_label", "stats_total", "accuracy"]
    list_filter = ["status", "pool", "topic", "level"]
    readonly_fields = _BankAdmin.readonly_fields + ["choice_0", "choice_1", "choice_2", "choice_3"]

    def get_readonly_fields(self, request, obj=None):
        # Urinishlarda ishlatilgan savolning variantlari o'zgarmaydi: saqlangan urinishlardagi variantlar
        # tartibi (option_order) noto'g'ri bo'lib qolardi. Matn va izohni tuzatish mumkin.
        ro = list(super().get_readonly_fields(request, obj))
        if obj and AttemptItem.objects.filter(question=obj).exists():
            ro += ["options", "correct_index"]
        return ro

    @admin.display(description="savol")
    def short(self, obj):
        return obj.text_uz[:70]


@admin.register(Problem)
class ProblemAdmin(_BankAdmin):
    list_display = ["id", "topic", "short", "answer", "unit", "tolerance_pct", "pool_label", "status_label",
                    "accuracy"]

    @admin.display(description="masala")
    def short(self, obj):
        return obj.text_uz[:70]


class ItemInline(TabularInline):
    model = AttemptItem
    extra = 0
    readonly_fields = ["order", "question", "problem", "option_order", "given_answer", "is_correct", "answered_at"]
    can_delete = False


@admin.register(Attempt)
class AttemptAdmin(ModelAdmin):
    list_display = ["started_at", "user", "assignment", "percent", "grade", "finished_at"]
    list_filter = ["grade"]
    raw_id_fields = ["user", "assignment"]
    inlines = [ItemInline]
